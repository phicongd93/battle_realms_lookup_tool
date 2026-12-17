// ======================================================================
// MODULE: brx-dbdiff — Engine: so sánh database
// So sánh toàn bộ sheet của hai database và đọc các sheet quy tắc của tab so sánh.
// ======================================================================
(function () {
    const { num, flag, isEmptyCell, cellStr, fmtNum, fmtCell } = BRX;

    // Hai ô có bằng nhau không (rỗng = rỗng, số so với sai số rất nhỏ, còn lại so sánh chuỗi).
    function sameCell(a, b) {
        if (isEmptyCell(a) && isEmptyCell(b)) return true;
        if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
        return cellStr(a) === cellStr(b);
    }

    const DIFF_LABEL_COLS = ['Name', 'ActualAbility', 'ActualWeapon', 'MapName', 'ThemeName', 'MusicName', 'ScriptName', 'FunctionName', 'EffectName', 'FileName'];

    // Đọc các sheet quy tắc dành cho tab so sánh (đều tùy chọn): DiffEnumMap, DiffSheets, DiffFieldLabels.
    async function readDiffRules(rulesWb) {
        const out = { enumMap: [], sheetInfo: {}, labels: [] };
        if (!rulesWb) return out;
        const has = n => rulesWb.sheetNames.includes(n);
        if (has('DiffEnumMap')) (await rulesWb.table('DiffEnumMap')).forEach(r => {
            const col = cellStr(r.Column), en = cellStr(r.EnumSheet);
            if (col && en) out.enumMap.push({ sheet: cellStr(r.Sheet) || '*', col, en });
        });
        if (has('DiffSheets')) (await rulesWb.table('DiffSheets')).forEach(r => {
            const sh = cellStr(r.Sheet);
            if (sh) out.sheetInfo[sh] = { priority: flag(r.Priority), note: cellStr(r.Note) };
        });
        if (has('DiffFieldLabels')) (await rulesWb.table('DiffFieldLabels')).forEach(r => {
            const col = cellStr(r.Column);
            if (col) out.labels.push({ sheet: cellStr(r.Sheet) || '*', col, en: cellStr(r.LabelEN), vi: cellStr(r.LabelVI) });
        });
        return out;
    }

    // So sánh từng sheet của hai database (sheet nằm ở một bên cũng được tính). Khóa dòng = cột đầu tiên (sheet Enum_* dùng cột Description); khóa trùng được đánh số #2, #3...
    // Sinh các bản ghi: sheetAdded/sheetRemoved, colAdded/colRemoved, rowRemoved/changed (theo thứ tự file cũ), rowAdded. Dùng bảng enum và nhãn trường từ file quy tắc để hiển thị; nhường luồng cho giao diện mỗi ~30ms. Trả { records, sheets, counts, notes, ... }.
    async function diffDatabases(oldWb, newWb, rules, onProgress) {
        rules = rules || { enumMap: [], sheetInfo: {}, labels: [] };
        // records: danh sách khác biệt; notes: ghi chú (khóa trùng, file giống nhau...); sheetStats: số liệu từng sheet.
        const records = [], notes = [], sheetStats = {};
        const names = newWb.sheetNames.slice();
        oldWb.sheetNames.forEach(n => { if (!names.includes(n)) names.push(n); });
        const oldHas = new Set(oldWb.sheetNames), newHas = new Set(newWb.sheetNames);

        // Bảng enum (Code -> Description) cho các sheet được nhắc trong DiffEnumMap, đọc sẵn để hiển thị đồng bộ.
        const enumTabs = { old: {}, new: {} };
        for (const en of new Set(rules.enumMap.map(e => e.en))) {
            for (const [side, wb] of [['old', oldWb], ['new', newWb]]) {
                if (!wb.sheetNames.includes(en)) continue;
                const rows = await wb.raw(en), m = new Map();
                const h = (rows[0] || []).map(cellStr);
                const ci = h.indexOf('Code') >= 0 ? h.indexOf('Code') : 0, di = h.indexOf('Description') >= 0 ? h.indexOf('Description') : 1;
                rows.slice(1).forEach(r => { if (r && typeof r[ci] === 'number' && !isEmptyCell(r[di])) m.set(r[ci], String(r[di]).trim()); });
                enumTabs[side][en] = m;
            }
        }
        const exactEnum = {}, starEnum = {}, exactLbl = {}, starLbl = {};
        rules.enumMap.forEach(e => { (e.sheet === '*' ? starEnum : exactEnum)[(e.sheet === '*' ? '' : e.sheet + '|') + e.col] = e.en; });
        rules.labels.forEach(l => { (l.sheet === '*' ? starLbl : exactLbl)[(l.sheet === '*' ? '' : l.sheet + '|') + l.col] = { en: l.en, vi: l.vi }; });
        const enumFor = (sh, col) => exactEnum[sh + '|' + col] || starEnum[col] || null;
        const labelFor = (sh, col) => exactLbl[sh + '|' + col] || starLbl[col] || null;
        const disp = (side, sh, col, v) => {
            const s = fmtCell(v);
            const en = enumFor(sh, col);
            if (en && s !== '' && typeof v === 'number' && enumTabs[side][en] && enumTabs[side][en].has(v)) return s + ' (' + enumTabs[side][en].get(v) + ')';
            return s;
        };

        // Tách hàng tiêu đề (tên cột trùng được đánh số #2, #3...) và các hàng dữ liệu của một phía.
        const parseSide = rows => {
            const out = { headers: [], idx: {}, rows: [] };
            if (!rows || !rows.length) return out;
            const seen = {};
            out.headers = (rows[0] || []).map(h => {
                let n = cellStr(h);
                if (!n) return '';
                seen[n] = (seen[n] || 0) + 1;
                if (seen[n] > 1) n += '#' + seen[n];
                return n;
            });
            out.headers.forEach((h, i) => { if (h) out.idx[h] = i; });
            out.rows = rows.slice(1);
            return out;
        };
        const firstIdx = p => p.headers.findIndex(h => h);
        let lastYield = Date.now();

        for (let si = 0; si < names.length; si++) {
            const sh = names[si];
            if (onProgress) onProgress(si, names.length, sh);
            if (Date.now() - lastYield > 30) { await new Promise(r => setTimeout(r, 0)); lastYield = Date.now(); }

            const O = parseSide(oldHas.has(sh) ? await oldWb.raw(sh) : null);
            const N = parseSide(newHas.has(sh) ? await newWb.raw(sh) : null);
            const st = sheetStats[sh] = { sheet: sh, idx: si, oldRows: O.rows.length, newRows: N.rows.length, changed: 0, rowAdded: 0, rowRemoved: 0, colAdded: 0, colRemoved: 0, sheetAdded: 0, sheetRemoved: 0, total: 0, onlyIn: oldHas.has(sh) ? (newHas.has(sh) ? '' : 'old') : 'new', priority: !!(rules.sheetInfo[sh] && rules.sheetInfo[sh].priority) };
            const push = rec => {
                rec.sheet = sh; rec.sheetIdx = si; rec.priority = st.priority;
                records.push(rec); st[rec.type]++; st.total++;
            };
            if (!oldHas.has(sh)) push({ type: 'sheetAdded', rowKey: '', keyDisp: '', label: '', field: '', fieldLabel: null, oldD: '', newD: N.rows.length + ' rows', cu: 'rows', newN: N.rows.length, num: false, delta: null, pct: null });
            if (!newHas.has(sh)) push({ type: 'sheetRemoved', rowKey: '', keyDisp: '', label: '', field: '', fieldLabel: null, oldD: O.rows.length + ' rows', newD: '', cu: 'rows', oldN: O.rows.length, num: false, delta: null, pct: null });

            // Chọn cột khóa của sheet: Enum_* ưu tiên cột Description, còn lại là cột đầu tiên có tiêu đề.
            const isEnum = /^Enum_/.test(sh);
            let keyName = null;
            for (const p of [N, O]) {
                if (keyName || !p.headers.length) continue;
                keyName = (isEnum && p.idx.Description !== undefined) ? 'Description' : p.headers[firstIdx(p)];
            }
            if (!keyName) continue;
            const kIdxOf = p => (p.idx[keyName] !== undefined ? p.idx[keyName] : firstIdx(p));
            // Lập chỉ mục hàng theo khóa; khóa trùng được đánh số để không mất dữ liệu (kèm ghi chú 'dup').
            const index = (p, side) => {
                const m = new Map(), order = [], seen = {};
                const kI = kIdxOf(p);
                let dups = 0;
                p.rows.forEach(r => {
                    if (!r || kI < 0 || isEmptyCell(r[kI])) return;
                    let k = typeof r[kI] === 'number' ? fmtNum(r[kI]) : String(r[kI]).trim();
                    seen[k] = (seen[k] || 0) + 1;
                    if (seen[k] > 1) { k += '#' + seen[k]; dups++; }
                    m.set(k, r); order.push(k);
                });
                if (dups) notes.push({ kind: 'dup', sheet: sh, n: dups, side, key: keyName });
                return { m, order };
            };
            const oi = index(O, 'old'), ni = index(N, 'new');
            const nameOf = (p, r) => {
                for (const c of DIFF_LABEL_COLS) {
                    const i = p.idx[c];
                    if (i !== undefined && typeof r[i] === 'string' && r[i].trim()) return r[i].trim();
                }
                return '';
            };
            const keyDisp = (side, k) => {
                const base = k.replace(/#\d+$/, '');
                const en = enumFor(sh, '(key)');
                const n = Number(base);
                if (en && base !== '' && isFinite(n) && enumTabs[side][en] && enumTabs[side][en].has(n)) return k + ' (' + enumTabs[side][en].get(n) + ')';
                return k;
            };
            const summary = (p, r, side) => {
                const kI = kIdxOf(p), parts = [];
                for (let i = 0; i < p.headers.length && parts.length < 8; i++) {
                    if (!p.headers[i] || i === kI || isEmptyCell(r[i])) continue;
                    parts.push(p.headers[i] + '=' + disp(side, sh, p.headers[i], r[i]));
                }
                return parts.join('; ');
            };

            // Cột thêm/bỏ (chỉ khi cả 2 phía đều có tiêu đề)
            const oldCols = O.headers.filter(Boolean), newCols = N.headers.filter(Boolean);
            if (oldCols.length && newCols.length) {
                const cnt = (p, c) => p.rows.reduce((a, r) => a + (r && !isEmptyCell(r[p.idx[c]]) ? 1 : 0), 0);
                newCols.filter(c => O.idx[c] === undefined).forEach(c => push({ type: 'colAdded', rowKey: '', keyDisp: '', label: '', field: c, fieldLabel: labelFor(sh, c), oldD: '', newD: cnt(N, c) + ' non-empty cells', cu: 'cells', newN: cnt(N, c), num: false, delta: null, pct: null }));
                oldCols.filter(c => N.idx[c] === undefined).forEach(c => push({ type: 'colRemoved', rowKey: '', keyDisp: '', label: '', field: c, fieldLabel: labelFor(sh, c), oldD: cnt(O, c) + ' non-empty cells', newD: '', cu: 'cells', oldN: cnt(O, c), num: false, delta: null, pct: null }));
            }

            // Hàng bị bỏ / đổi giá trị (theo thứ tự file cũ), rồi hàng mới thêm
            const common = newCols.filter(c => O.idx[c] !== undefined && c !== keyName);
            oi.order.forEach(k => {
                const ro = oi.m.get(k), rn = ni.m.get(k);
                if (!rn) {
                    push({ type: 'rowRemoved', rowKey: k, keyDisp: keyDisp('old', k), label: nameOf(O, ro), field: '', fieldLabel: null, oldD: summary(O, ro, 'old'), newD: '', num: false, delta: null, pct: null });
                    return;
                }
                const lbl = nameOf(N, rn) || nameOf(O, ro);
                common.forEach(c => {
                    const a = ro[O.idx[c]], b = rn[N.idx[c]];
                    if (sameCell(a, b)) return;
                    const num = typeof a === 'number' && typeof b === 'number';
                    push({ type: 'changed', rowKey: k, keyDisp: keyDisp('new', k), label: lbl, field: c, fieldLabel: labelFor(sh, c), oldD: disp('old', sh, c, a), newD: disp('new', sh, c, b), num, delta: num ? b - a : null, pct: num && a !== 0 ? (b - a) / Math.abs(a) * 100 : null });
                });
            });
            ni.order.forEach(k => {
                if (oi.m.has(k)) return;
                const rn = ni.m.get(k);
                push({ type: 'rowAdded', rowKey: k, keyDisp: keyDisp('new', k), label: nameOf(N, rn), field: '', fieldLabel: null, oldD: '', newD: summary(N, rn, 'new'), num: false, delta: null, pct: null });
            });
        }
        const counts = { changed: 0, rowAdded: 0, rowRemoved: 0, colAdded: 0, colRemoved: 0, sheetAdded: 0, sheetRemoved: 0 };
        records.forEach(r => { counts[r.type]++; });
        return { records, sheets: names.map(n => sheetStats[n]), counts, notes, oldSheetCount: oldWb.sheetNames.length, newSheetCount: newWb.sheetNames.length };
    }

    Object.assign(BRX, { readDiffRules, diffDatabases });
})();
