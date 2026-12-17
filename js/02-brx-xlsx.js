// ======================================================================
// MODULE: brx-xlsx — Engine: đọc .xlsx
// Đọc file .xlsx offline (zip + XML) và trả về workbook { sheetNames, raw(), table() }.
// ======================================================================
(function () {
    const { BiError } = BRX;

    const dec = new TextDecoder('utf-8');

    // Giải nén dữ liệu deflate-raw bằng DecompressionStream của trình duyệt.
    async function inflateRaw(bytes) {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        return new Uint8Array(await new Response(stream).arrayBuffer());
    }

    // Đọc thư mục trung tâm của file zip (.xlsx) và trả về bảng entry: tên -> vị trí/kích thước/kiểu nén.
    function readZip(buf) {
        const u8 = new Uint8Array(buf), dv = new DataView(buf);
        let eocd = -1;
        for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
            if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
        }
        if (eocd < 0) throw new BiError('Not a valid .xlsx file (cannot read the zip structure).', 'Không phải file .xlsx hợp lệ (không đọc được cấu trúc zip).');
        const count = dv.getUint16(eocd + 10, true), cdOff = dv.getUint32(eocd + 16, true);
        const entries = {};
        let p = cdOff;
        for (let i = 0; i < count; i++) {
            if (dv.getUint32(p, true) !== 0x02014b50) break;
            const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
            const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
            const lho = dv.getUint32(p + 42, true);
            const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
            entries[name] = { method, csize, lho };
            p += 46 + nlen + elen + clen;
        }
        return { u8, dv, entries };
    }

    // Đọc và giải nén một entry của zip thành chuỗi văn bản (null nếu không có).
    async function readEntry(zip, name) {
        const e = zip.entries[name];
        if (!e) return null;
        const nlen = zip.dv.getUint16(e.lho + 26, true), elen = zip.dv.getUint16(e.lho + 28, true);
        const start = e.lho + 30 + nlen + elen;
        const data = zip.u8.subarray(start, start + e.csize);
        return dec.decode(e.method === 0 ? data : await inflateRaw(data));
    }

    // Giải mã thực thể XML (&lt; &#65; ...) thành ký tự thường.
    function unesc(s) {
        return s.replace(/&(#x[0-9a-fA-F]+|#\d+|lt|gt|amp|quot|apos);/g, (m, g) => {
            if (g === 'lt') return '<'; if (g === 'gt') return '>'; if (g === 'amp') return '&';
            if (g === 'quot') return '"'; if (g === 'apos') return "'";
            return String.fromCodePoint(g[1] === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10));
        });
    }

    // Tách các thuộc tính name="value" của một thẻ XML thành đối tượng.
    function attrs(str) {
        const o = {};
        str.replace(/([\w:.-]+)\s*=\s*"([^"]*)"/g, (m, k, v) => { o[k] = unesc(v); return m; });
        return o;
    }

    // Đổi tham chiếu ô (vd "AB12") thành chỉ số cột 0-based (A = 0, B = 1...).
    function colIndex(ref) {
        const m = /^([A-Z]+)/.exec(ref); let n = 0;
        for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
        return n - 1;
    }

    // Đọc bảng chuỗi dùng chung (sharedStrings.xml) thành mảng chuỗi.
    function parseShared(xml) {
        const out = [];
        if (!xml) return out;
        xml.replace(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g, (m, body) => {
            let s = '';
            (body || '').replace(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g, (m2, t) => { s += unesc(t || ''); return m2; });
            out.push(s);
            return m;
        });
        return out;
    }

    // Đọc XML của một sheet thành mảng dòng (mảng giá trị theo cột; số giữ kiểu number).
    function parseSheet(xml, shared) {
        const rows = [];
        xml.replace(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g, (m, ra, body) => {
            const ri = (attrs(ra).r ? parseInt(attrs(ra).r, 10) : rows.length + 1) - 1;
            const row = [];
            (body || '').replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (m2, ca, cb) => {
                const a = attrs(ca);
                const ci = a.r ? colIndex(a.r) : row.length;
                let val = null;
                if (cb) {
                    // Giải mã giá trị ô theo kiểu t: inlineStr, s (chuỗi chung), str, b (đúng/sai), e (lỗi -> null), còn lại là số.
                    const v = /<v>([\s\S]*?)<\/v>/.exec(cb);
                    if (a.t === 'inlineStr') {
                        let s = '';
                        cb.replace(/<t\b[^>]*?>([\s\S]*?)<\/t>/g, (m3, t) => { s += unesc(t); return m3; });
                        val = s;
                    } else if (v) {
                        const raw = v[1];
                        if (a.t === 's') val = shared[parseInt(raw, 10)];
                        else if (a.t === 'str') val = unesc(raw);
                        else if (a.t === 'b') val = raw === '1';
                        else if (a.t === 'e') val = null;
                        else val = raw === '' ? null : Number(raw);
                    }
                }
                row[ci] = val === undefined ? null : val;
                return m2;
            });
            rows[ri] = row;
            return m;
        });
        return rows;
    }

    // Đọc một file .xlsx (ArrayBuffer) và trả về { sheetNames, raw(tên), table(tên) }: raw = mảng dòng thô; table = mảng đối tượng theo hàng tiêu đề (bỏ dòng có ô đầu trống). Kết quả từng sheet được cache.
    async function readWorkbook(arrayBuffer) {
        const zip = readZip(arrayBuffer);
        const wbXml = await readEntry(zip, 'xl/workbook.xml');
        if (!wbXml) throw new BiError('Missing xl/workbook.xml: this is not an .xlsx file.', 'Thiếu xl/workbook.xml: file không phải .xlsx.');
        // Tìm file XML của từng sheet qua workbook.xml và bảng quan hệ (rels).
        const relXml = await readEntry(zip, 'xl/_rels/workbook.xml.rels') || '';
        const rels = {};
        relXml.replace(/<Relationship\b([^>]*?)\/?>/g, (m, a) => { const o = attrs(a); rels[o.Id] = o.Target; return m; });
        const sheets = {};
        const sheetNames = [];
        wbXml.replace(/<sheet\b([^>]*?)\/?>/g, (m, a) => {
            const o = attrs(a);
            let t = rels[o['r:id']] || '';
            t = t.replace(/^\/?(xl\/)?/, '');
            sheets[o.name] = 'xl/' + t;
            sheetNames.push(o.name);
            return m;
        });
        // Bảng chuỗi dùng chung (ô kiểu 's' tham chiếu vào đây).
        const shared = parseShared(await readEntry(zip, 'xl/sharedStrings.xml'));
        const cache = {}, rawCache = {};
        return {
            sheetNames,
            // Hàng thô của 1 sheet (mảng các mảng ô, đã cắt hàng trống cuối) - dùng cho so sánh database
            async raw(name) {
                if (rawCache[name]) return rawCache[name];
                if (!sheets[name]) throw new BiError('Sheet "' + name + '" not found.', 'Không tìm thấy sheet "' + name + '".');
                const xml = await readEntry(zip, sheets[name]);
                const sp = parseSheet(xml, shared);
                const rows = [];
                for (let i = 0; i < sp.length; i++) rows.push(sp[i] ? Array.from(sp[i], v => (v === undefined ? null : v)) : []);
                const blank = r => !r || r.every(v => v === null || v === undefined || (typeof v === 'string' && v.trim() === ''));
                while (rows.length && blank(rows[rows.length - 1])) rows.pop();
                rawCache[name] = rows;
                return rows;
            },
            async table(name) {
                if (cache[name]) return cache[name];
                if (!sheets[name]) throw new BiError('Sheet "' + name + '" not found.', 'Không tìm thấy sheet "' + name + '".');
                const xml = await readEntry(zip, sheets[name]);
                const rows = parseSheet(xml, shared);
                const head = (rows[0] || []).map(h => (h == null ? '' : String(h).trim()));
                const out = [];
                for (let i = 1; i < rows.length; i++) {
                    const r = rows[i];
                    if (!r || r[0] == null || r[0] === '') continue;
                    const o = {};
                    head.forEach((h, ci) => { if (h) o[h] = r[ci] === undefined ? null : r[ci]; });
                    out.push(o);
                }
                cache[name] = out;
                return out;
            }
        };
    }

    Object.assign(BRX, { readWorkbook });
})();
