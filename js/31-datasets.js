// ======================================================================
// MODULE: datasets — Bộ dữ liệu & xuất HTML
// Đăng ký, chuyển đổi, ghi nhớ bộ dữ liệu; dựng lại file HTML để xuất.
// Phụ thuộc: data-block, unit-model
// ======================================================================

// ----------------------------------------------------------------------
// Trạng thái bộ dữ liệu
// ----------------------------------------------------------------------

// Bộ dữ liệu: chọn bộ đang dùng, nạp từ Excel, ghi nhớ, xuất HTML.
// Khóa localStorage lưu các bộ dữ liệu do người dùng nạp.
const DATASET_STORE_KEY = 'brUserDatasets';

// Khóa localStorage lưu bộ dữ liệu đang dùng.
const ACTIVE_DATASET_KEY = 'brActiveDataset';

// Khóa localStorage lưu các mảng nằm trong mã nguồn HTML mà người dùng đã xóa (ẩn cho tới khi xuất HTML mới).
const HIDDEN_DATASET_KEY = 'brHiddenDatasets';

// Khóa của bộ dữ liệu đang dùng.
let activeDatasetKey = '';

// Tập khóa các mảng trong mã nguồn đã bị ẩn.
let hiddenDatasetKeys = new Set();

// Bộ dữ liệu mới vừa đọc từ Excel, đang chờ người dùng bấm áp dụng.
let pendingUpdate = null;

// ----------------------------------------------------------------------
// Đăng ký và chuyển bộ dữ liệu
// ----------------------------------------------------------------------

// Lưu tập khóa mảng đã ẩn vào localStorage.
function saveHiddenKeys() { try { localStorage.setItem(HIDDEN_DATASET_KEY, JSON.stringify(Array.from(hiddenDatasetKeys))); } catch (e) {} }

// Đăng ký các bộ dữ liệu: đánh dấu bộ trong mã nguồn, gỡ bộ đã ẩn, nạp thêm bộ đã ghi nhớ trong trình duyệt.
function registerStoredDatasets() {
    BR_DATASETS.forEach(d => { d.inSource = true; });
    try { hiddenDatasetKeys = new Set(JSON.parse(localStorage.getItem(HIDDEN_DATASET_KEY) || '[]')); } catch (e) { hiddenDatasetKeys = new Set(); }
    hiddenDatasetKeys.delete('RAW_UNITS'); // mảng gốc không bao giờ bị ẩn
    for (let i = BR_DATASETS.length - 1; i >= 0; i--) { if (hiddenDatasetKeys.has(BR_DATASETS[i].key)) BR_DATASETS.splice(i, 1); }
    try {
        const arr = JSON.parse(localStorage.getItem(DATASET_STORE_KEY) || '[]');
        arr.forEach(d => {
            if (d && d.key && Array.isArray(d.units) && !BR_DATASETS.some(x => x.key === d.key)) {
                BR_DATASETS.push({ key: d.key, label: d.label || d.key, units: d.units, inSource: false, persist: true });
            }
        });
    } catch (e) { /* localStorage không khả dụng */ }
}

// Chọn bộ dữ liệu ban đầu: bộ đã dùng lần trước nếu còn, ngược lại bộ cuối cùng.
function pickInitialDataset() {
    let key = '';
    try { key = localStorage.getItem(ACTIVE_DATASET_KEY) || ''; } catch (e) {}
    if (!BR_DATASETS.some(d => d.key === key)) key = BR_DATASETS[BR_DATASETS.length - 1].key;
    activateDataset(key, false);
}

// Chuyển sang bộ dữ liệu key: dựng lại UNITS, xóa cache khắc chế, bật cột Fire nếu có đơn vị dùng Fire + giáp lửa hợp lệ, kiểm tra giáp lỗi, lưu lựa chọn.
// rerender = true: nạp lại ô chọn đơn vị, vẽ lại các tab và báo nếu đơn vị đang chọn trước đó không tồn tại trong bộ mới.
function activateDataset(key, rerender) {
    const ds = BR_DATASETS.find(d => d.key === key);
    if (!ds) return;

    // 1. Lưu lại danh sách và các đơn vị đang chọn của bộ dữ liệu CŨ
    const prevUnitsCache = UNITS.slice();
    const prevLookupIds = rerender ? msGet('stickyUnitSelect') : [];
    const prevCompA = rerender ? getVal('stickyUnitASelect') : '';
    const prevCompB = rerender ? getVal('stickyUnitBSelect') : '';

    // 2. Nạp bộ dữ liệu MỚI vào biến UNITS
    activeDatasetKey = key;
    // Chỉ bật loại sát thương/cột giáp Fire khi bộ dữ liệu thực sự có đơn vị gây sát thương Fire VÀ có chỉ số giáp Fire hợp lệ
    // (Bỏ qua cột AMFire giữ chỗ mặc định trong database gốc khi không có lính đánh lửa)
    const datasetUsesFire = ds.units.some(u => u.melee === 'Fire' || u.missile === 'Fire' || u.skill === 'Fire');
    hasFireSupport = datasetUsesFire && ds.units.some(u => Number.isFinite(u.f));
    UNITS = buildUnits(ds.units);
    // Làm mới bộ nhớ đệm khắc chế khi chuyển sang bộ dữ liệu khác
    twoWayCountersCache.clear();
    armorIssues = collectArmorIssues(UNITS);
    renderDataIssueBanner();
    if (MSEL.stickyWeaknessDmgSelect) refreshStaticMsels();
    try { localStorage.setItem(ACTIVE_DATASET_KEY, key); } catch (e) {}

    if (rerender) {
        // 3. Đối chiếu đơn vị cũ với danh sách mới để tìm ra những đơn vị bị thiếu
        const newIds = new Set(UNITS.map(u => u.id));
        const missingNames = [];
        const checkMiss = (id) => {
            if (!id || newIds.has(id)) return;
            const oldUnit = prevUnitsCache.find(u => u.id === id);
            const label = oldUnit ? oldUnit.name : id; // Lấy tên thật (vd Spearman), nếu không thấy mới dùng mã id
            if (!missingNames.includes(label)) missingNames.push(label);
        };

        prevLookupIds.forEach(checkMiss);
        checkMiss(prevCompA);
        checkMiss(prevCompB);

        populateLookupUnits();
        populateCompareDropdowns();
        renderResults();
        renderWeaknessFilter();
        renderComparison();
        updateFilterStates();

        // 4. Hiện cảnh báo nếu có đơn vị bị thiếu
        if (missingNames.length > 0) {
            dmSetStatus(() => '⚠️ ' + L(
                'Switched dataset. Note: previously selected unit(s) were not found in this dataset and have been cleared: ',
                'Đã đổi bộ dữ liệu. Lưu ý: (các) đơn vị đã chọn trước đó không tìm thấy trong bộ dữ liệu này nên đã bị xóa: '
            ) + missingNames.join(', '), 'dm-warn');
        } else {
            dmSetStatus('', '');
        }
    }
}

// Tạo khóa + nhãn cho mảng mới (UPDATEddmmyy_UNITS, thêm _2, _3... nếu trùng).
// fileName: tên file database được chọn (bỏ đuôi .xlsx) làm nhãn; không có tên thì dùng ngày.
function nextUpdateMeta(fileName) {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    const stamp = ddmmyy(d);
    let key = 'UPDATE' + stamp + '_UNITS', i = 2;
    while (BR_DATASETS.some(x => x.key === key) || hiddenDatasetKeys.has(key)) { key = 'UPDATE' + stamp + '_' + i + '_UNITS'; i++; }
    const base = String(fileName || '').replace(/\.xlsx$/i, '').trim();
    return { key, label: base || ('Update ' + p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + (i > 2 ? ' (' + (i - 1) + ')' : '')) };
}

// ----------------------------------------------------------------------
// Xuất file HTML
// ----------------------------------------------------------------------

// JSON để nhúng vào khối <script>: thoát dấu "<" (tránh thẻ đóng script), U+2028 và U+2029.
function jsonForScript(v) {
    return JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// Dựng lại mã nguồn HTML hiện tại kèm các mảng dữ liệu mới để tải về.
// PHỤ THUỘC: gắn chặt với định dạng khai báo dữ liệu trong module data-block ("QUY ƯỚC DỮ LIỆU"): dấu mốc /*BR_DATA_END*/ (chỉ được nhận khi đứng riêng một dòng), dòng "const TÊN = [" ... "];" và "BR_DATASETS.push({ key: 'TÊN'". Đổi một bên thì sửa cả hai.
async function buildExportHtml() {
    let html = window.BR_PRISTINE_HTML || '';
    const markerRe = /^\/\*BR_DATA_END\*\/[ \t\r]*$/m;

    const toDataUrl = async (url) => {
        try {
            const res = await fetch(url);
            if (!res.ok) return null;
            const blob = await res.blob();
            return await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsDataURL(blob);
            });
        } catch (e) { return null; }
    };

    if (html && !markerRe.test(html)) {
        const fetchText = async (url) => {
            const res = await fetch(url);
            if (!res.ok) throw new Error(L(`Cannot load file: ${url}`, `Không tải được tệp: ${url}`));
            return (await res.text()).replace(/\r\n/g, '\n').replace(/\n$/, '');
        };

        // 1. Gom CSS + nhúng ảnh nền url(...) bên trong CSS
        const cssMatches = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](css\/([^"']+))["'][^>]*>/gi)];
        for (const m of cssMatches) {
            let cssText = await fetchText(m[1]);
            const urlMatches = [...cssText.matchAll(/url\(([^)]+)\)/gi)];
            for (const um of urlMatches) {
                const rawUrl = um[1].trim().replace(/^['"]|['"]$/g, '');
                if (rawUrl.startsWith('data:') || rawUrl.startsWith('http') || rawUrl.includes('${')) continue;
                const cleanPath = rawUrl.replace(/^(\.\.\/)+/, '');
                const dataUrl = await toDataUrl(cleanPath);
                if (dataUrl) cssText = cssText.replace(um[0], () => `url("${dataUrl}")`);
            }
            const modName = m[2].replace(/^\d+-/, '').replace(/\.css$/i, '');
            html = html.replace(m[0], () => `<style id="css-${modName}">\n${cssText}\n</style>`);
        }

        // 2. Gom JS
        const jsMatches = [...html.matchAll(/<script\b[^>]*src=["'](js\/([^"']+))["'][^>]*><\/script>/gi)];
        for (const m of jsMatches) {
            const jsText = await fetchText(m[1]);
            const modName = m[2].replace(/^\d+-/, '').replace(/\.js$/i, '');
            html = html.replace(m[0], () => `<script id="mod-${modName}">\n${jsText}\n<\/script>`);
        }

        // 3. Nhúng favicon / ảnh tĩnh trong thẻ HTML (bỏ qua mẫu biến ${...} trong JS)
        const imgMatches = [...html.matchAll(/(<(?:link|img)\b[^>]*?(?:href|src)=["'])(images\/[^"'$]+)(["'][^>]*>)/gi)];
        for (const m of imgMatches) {
            const dataUrl = await toDataUrl(m[2]);
            if (dataUrl) html = html.replace(m[0], () => `${m[1]}${dataUrl}${m[3]}`);
        }

        // 4. Nhúng toàn bộ icon units từ danh sách UNITS hiện có
        const unitImgMap = {};
        const allIds = new Set();
        BR_DATASETS.forEach(ds => (ds.units || []).forEach(u => { if (u.id) allIds.add(u.id); }));
        for (const id of allIds) {
            for (const ext of ['png', 'webp', 'jpg']) {
                const path = `images/units/${id}.${ext}`;
                const dataUrl = await toDataUrl(path);
                if (dataUrl) { unitImgMap[path] = dataUrl; break; }
            }
        }
        if (Object.keys(unitImgMap).length > 0) {
            const mapScript = `<script id="mod-embedded-images">\nwindow.BR_EMBEDDED_IMAGES = ${jsonForScript(unitImgMap)};\n` +
                `(function(){const r=s=>window.BR_EMBEDDED_IMAGES[s]||s;const o=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(n==="src"&&typeof v==="string"&&window.BR_EMBEDDED_IMAGES[v])v=window.BR_EMBEDDED_IMAGES[v];return o.call(this,n,v);};const d=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,"src");if(d&&d.set)Object.defineProperty(HTMLImageElement.prototype,"src",{get:d.get,set:function(v){return d.set.call(this,r(v));}});new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;(n.tagName==="IMG"?[n]:n.querySelectorAll("img")).forEach(i=>{const s=i.getAttribute("src");if(s&&window.BR_EMBEDDED_IMAGES[s])i.setAttribute("src",window.BR_EMBEDDED_IMAGES[s]);});}}).observe(document.documentElement,{childList:true,subtree:true});})();\n<\/script>\n`;
            html = html.replace('<script id="mod-', mapScript + '<script id="mod-', 1);
        }
    }

    if (!html || !markerRe.test(html)) {
        throw new Error(L(
            'Cannot rebuild the page source in this browser (run via a local/online web server, or missing the /*BR_DATA_END*/ marker on its own line in the source code).',
            'Không dựng lại được mã nguồn trang trong trình duyệt này (hãy chạy trang qua web server, hoặc thiếu dấu mốc /*BR_DATA_END*/ đứng riêng một dòng trong mã nguồn).'
        ));
    }

    html = html.replace(/(<html\b[^>]*?)\sdata-theme="[^"]*"/, '$1');
    html = html.replace(/(<html\b[^>]*?)\sdata-lang="[^"]*"/, '$1');
    html = html.replace(/(<html\b[^>]*?)\sclass="[^"]*lang-ready[^"]*"/, '$1');
    html = html.replace(/<div class="msel-panel"[\s\S]*?<\/div>\s*(?=<\/body>)/i, '');

    hiddenDatasetKeys.forEach(k => {
        if (!/^\w+$/.test(k) || k === 'RAW_UNITS') return;
        html = html.replace(new RegExp('^const ' + k + ' = \\[[\\s\\S]*?^\\];\\r?\\n', 'm'), '');
        html = html.replace(new RegExp('^BR_DATASETS\\.push\\(\\{ key: [\'"]' + k + '[\'"][^\\r\\n]*\\r?\\n', 'm'), '');
    });

    const extra = BR_DATASETS.filter(d => !d.inSource).map(d =>
        'const ' + d.key + ' = [\n' + d.units.map(u => '  ' + jsonForScript(u)).join(',\n') + '\n];\n' +
        'BR_DATASETS.push({ key: ' + jsonForScript(d.key) + ', label: ' + jsonForScript(d.label) + ', units: ' + d.key + ' });\n'
    ).join('');

    return html.replace(markerRe, m => extra + m);
}

// Ghi các bộ dữ liệu "ghi nhớ" (không nằm trong mã nguồn) vào localStorage; không còn bộ nào thì xóa khóa.
function persistDatasets() {
    const list = BR_DATASETS.filter(d => d.persist && !d.inSource).map(d => ({ key: d.key, label: d.label, units: d.units }));
    if (list.length) localStorage.setItem(DATASET_STORE_KEY, JSON.stringify(list)); else localStorage.removeItem(DATASET_STORE_KEY);
}
