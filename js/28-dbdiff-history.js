// ======================================================================
// MODULE: dbdiff-history — Tab 4 — Lịch sử so sánh
// Lưu/khôi phục các lần so sánh (localStorage + IndexedDB).
// Phụ thuộc: dbdiff-view
// ======================================================================

// ----------------------------------------------------------------------
// Chỉ mục lịch sử và đóng gói dữ liệu
// ----------------------------------------------------------------------

// Lịch sử so sánh: mỗi lần so sánh xong được lưu (tối đa DD_HIST_MAX lần, mới nhất trước).
// Chỉ mục lịch sử lưu ở localStorage dưới khóa này; dữ liệu nặng nằm ở IndexedDB.
const DD_HIST_IDX = 'brDbDiffHistIdx', DD_HIST_PFX = 'brDbDiffHist:', DD_HIST_MAX = 10;

// Đọc chỉ mục lịch sử từ localStorage (mảng rỗng nếu hỏng).
function ddHistIndex() {
    try { const a = JSON.parse(localStorage.getItem(DD_HIST_IDX) || '[]'); return Array.isArray(a) ? a.filter(e => e && e.id) : []; } catch (e) { return []; }
}

// Ghi chỉ mục lịch sử vào localStorage.
function ddHistWriteIndex(arr) {
    try { if (arr.length) localStorage.setItem(DD_HIST_IDX, JSON.stringify(arr)); else localStorage.removeItem(DD_HIST_IDX); return true; } catch (e) { return false; }
}

// Nén chuỗi JSON bằng gzip + base64 ("g:..."); trình duyệt không có CompressionStream thì lưu thô ("j:...").
async function ddPack(text) {
    if (typeof CompressionStream === 'undefined') return 'j:' + text;
    const buf = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return 'g:' + btoa(bin);
}

// Giải nén chuỗi do ddPack tạo ra.
async function ddUnpack(s) {
    if (s.startsWith('j:')) return s.slice(2);
    const bin = atob(s.slice(2)), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

// Chụp trạng thái các ô lọc hiện tại để lưu cùng lần so sánh.
function ddCaptureFilters() {
    const v = id => (byId(id) ? byId(id).value : '');
    return {
        group: v('ddFGroup'), valKind: v('ddFValKind'), dir: v('ddFDir'), minPct: v('ddFMinPct'), sort: v('ddFSort'), kw: v('ddFKeyword'),
        sheets: msGet('ddFSheet'), fields: msGet('ddFField'), types: msGet('ddFType'), cols: msGet('ddFSearchCols'),
        rev: !!ddState.sortRev, pageSize: ddState.pageSize
    };
}

// Áp trạng thái ô lọc đã lưu trở lại giao diện.
function ddApplyFilterState(f) {
    f = f || {};
    const setv = (id, val, def) => {
        const e = byId(id);
        if (!e) return;
        e.value = val == null ? def : val;
        if (e.tagName === 'SELECT' && e.value !== String(val)) e.value = def;
    };
    setv('ddFGroup', f.group, 'ALL'); setv('ddFValKind', f.valKind, 'ALL'); setv('ddFDir', f.dir, 'ALL'); setv('ddFSort', f.sort, 'DEFAULT');
    setv('ddFMinPct', f.minPct, ''); setv('ddFKeyword', f.kw, '');
    msSet('ddFSheet', f.sheets || [], true); msSet('ddFField', f.fields || [], true); msSet('ddFType', f.types || [], true); msSet('ddFSearchCols', f.cols || [], true);
    ddState.sortRev = !!f.rev;
    if (f.pageSize === 50 || f.pageSize === 100 || f.pageSize === 250 || f.pageSize === 500) ddState.pageSize = f.pageSize;
    ddSyncSortRev();
    updateFilterStates();
}

// Lưu bộ lọc hiện tại vào bản ghi lịch sử đang xem (gom lại, trễ ngắn để không ghi liên tục).
function ddHistQueueSaveFilters() {
    if (!ddState.histId) return;
    clearTimeout(ddState.histTimer);
    ddState.histTimer = setTimeout(() => {
        const idx = ddHistIndex(), e = idx.find(x => x.id === ddState.histId);
        if (e) { e.f = ddCaptureFilters(); ddHistWriteIndex(idx); }
    }, 400);
}

// Nhãn một mục lịch sử: dd/mm/yyyy hh:mm — file cũ → file mới (số khác biệt).
function ddHistLabel(e) {
    const d = new Date(e.ts), p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ' — ' + e.oldName + ' → ' + e.newName + ' (' + e.n + ')';
}

// Vẽ lại danh sách lịch sử và chọn mục sel; ẩn bảng nếu rỗng.
function ddHistRefreshUI(selectId) {
    const sel = byId('ddHistSelect'), panel = byId('ddHistPanel');
    if (!sel || !panel) return;
    const idx = ddHistIndex(), prev = sel.value;
    sel.innerHTML = '';
    idx.forEach(e => { const o = document.createElement('option'); o.value = e.id; o.textContent = ddHistLabel(e); sel.appendChild(o); });
    if (selectId && idx.some(e => e.id === selectId)) sel.value = selectId;
    else if (idx.some(e => e.id === prev)) sel.value = prev;
    panel.style.display = idx.length ? '' : 'none';
}

// ----------------------------------------------------------------------
// Kho IndexedDB
// ----------------------------------------------------------------------

// Kho IndexedDB lưu dữ liệu nặng của lịch sử so sánh.
const DD_IDB_NAME = 'brDbDiffStore', DD_IDB_STORE = 'diffs';

// Mở (hoặc tạo) cơ sở dữ liệu IndexedDB của lịch sử.
function ddIdbOpen() {
    return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('No IndexedDB'));
        const req = indexedDB.open(DD_IDB_NAME, 1);
        req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains(DD_IDB_STORE)) {
                req.result.createObjectStore(DD_IDB_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

// Ghi một giá trị vào IndexedDB; nếu bị chặn thì dự phòng bằng localStorage. Trả về true nếu lưu được.
async function ddStorePut(id, val) {
    try {
        const db = await ddIdbOpen();
        await new Promise((res, rej) => {
            const tx = db.transaction(DD_IDB_STORE, 'readwrite');
            tx.objectStore(DD_IDB_STORE).put(val, id);
            tx.oncomplete = () => { db.close(); res(); };
            tx.onerror = () => { db.close(); rej(tx.error); };
        });
        return true;
    } catch (e) {
        // Dự phòng: dùng localStorage nếu IndexedDB bị chặn
        try { localStorage.setItem(DD_HIST_PFX + id, val); return true; } catch (e2) { return false; }
    }
}

// Đọc một giá trị lịch sử: ưu tiên localStorage (tương thích bản lưu cũ), sau đó IndexedDB.
async function ddStoreGet(id) {
    // Ưu tiên tìm trong localStorage trước (tương thích các bản lưu cũ trước khi nâng cấp)
    try {
        const legacy = localStorage.getItem(DD_HIST_PFX + id);
        if (legacy) return legacy;
    } catch (e) {}
    try {
        const db = await ddIdbOpen();
        return await new Promise((res, rej) => {
            const tx = db.transaction(DD_IDB_STORE, 'readonly');
            const req = tx.objectStore(DD_IDB_STORE).get(id);
            req.onsuccess = () => { db.close(); res(req.result || null); };
            req.onerror = () => { db.close(); rej(req.error); };
        });
    } catch (e) { return null; }
}

// ----------------------------------------------------------------------
// Lưu / khôi phục / xóa lịch sử
// ----------------------------------------------------------------------

// Xóa dữ liệu của một mục lịch sử ở cả localStorage và IndexedDB.
async function ddHistRemoveData(id) {
    try { localStorage.removeItem(DD_HIST_PFX + id); } catch (e) {}
    try {
        const db = await ddIdbOpen();
        await new Promise(res => {
            const tx = db.transaction(DD_IDB_STORE, 'readwrite');
            tx.objectStore(DD_IDB_STORE).delete(id);
            tx.oncomplete = tx.onerror = () => { db.close(); res(); };
        });
    } catch (e) {}
}

// Lưu kết quả vừa so sánh vào IndexedDB (dự phòng localStorage) và chỉ mục, giữ tối đa DD_HIST_MAX lần (mục cũ nhất bị xóa). Trả { ok, lost }.
async function ddHistSave(res) {
    ddState.histId = null;
    const text = JSON.stringify({ records: res.records, sheets: res.sheets, counts: res.counts, notes: res.notes, oldSheetCount: res.oldSheetCount, newSheetCount: res.newSheetCount, rulesUsed: res.rulesUsed, fileNames: res.fileNames }, (k, v) => (k === '_hc' ? undefined : v));
    const payload = await ddPack(text);
    const id = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const meta = { id, ts: Date.now(), oldName: res.fileNames.old, newName: res.fileNames.new, n: res.records.length, f: ddCaptureFilters() };
    let idx = ddHistIndex(), lost = 0;

    // Xóa các bản vượt quá giới hạn DD_HIST_MAX (10 lần)
    for (const oldItem of idx.slice(DD_HIST_MAX - 1)) {
        await ddHistRemoveData(oldItem.id);
        lost++;
    }
    idx = idx.slice(0, DD_HIST_MAX - 1);

    const saved = await ddStorePut(id, payload);
    if (!saved || !ddHistWriteIndex([meta].concat(idx))) {
        await ddHistRemoveData(id);
        return { ok: false, lost };
    }
    ddState.histId = id;
    return { ok: true, lost };
}

// Khôi phục một lần so sánh từ lịch sử (kết quả + bộ lọc) mà không cần nạp lại file. Nếu mục hoặc dữ liệu chi tiết đã bị xóa thì báo lỗi và gỡ mục khỏi danh sách.
async function ddHistRestore() {
    if (ddState.running) return;
    const sel = byId('ddHistSelect');
    const id = sel ? sel.value : '';
    const idx = ddHistIndex();
    const meta = idx.find(e => e.id === id);

    // Nếu không tìm thấy thông tin bản lưu trong danh sách
    if (!meta) {
        ddHistRefreshUI();
        ddStatus(() => '❌ ' + L(
            'Saved comparison not found (it may have been deleted in another tab or cleared by the browser).',
            'Không tìm thấy bản lưu này (có thể đã bị xóa ở tab khác hoặc trình duyệt đã dọn bộ nhớ).'
        ), 'dm-err');
        return;
    }

    ddStatus(() => L('Restoring...', 'Đang khôi phục...'), '');
    try {
        // Lấy dữ liệu chi tiết (đã nén) của bản lưu.
        const raw = await ddStoreGet(id);
        if (!raw) {
            // Dữ liệu chi tiết đã bị xóa khỏi IndexedDB/localStorage -> xóa tên khỏi danh sách và báo đỏ
            ddHistWriteIndex(idx.filter(e => e.id !== id));
            ddHistRefreshUI();
            ddStatus(() => '❌ ' + L(
                'Detailed data for this saved comparison is missing or was cleared by the browser → Removed from the list.',
                'Dữ liệu chi tiết của bản lưu này bị thiếu hoặc đã bị xóa từ trình duyệt → Đã loại bỏ khỏi danh sách.'
            ), 'dm-err');
            return;
        }
        
        // Xả RAM trước khi nạp mới
        ddState.result = null;
        ddState.filtered = [];
        
        const res = JSON.parse(await ddUnpack(raw));
        ddState.result = res; ddState.page = 1; ddState.histId = id;
        ddRebuildSheetSelect();
        ddApplyFilterState(meta.f);
        renderDbDiff();
        ddStatus(() => '✅ ' + L('Restored: ', 'Đã khôi phục: ') + meta.oldName + ' → ' + meta.newName + ' (' + res.records.length + L(' differences)', ' khác biệt)'), 'dm-ok');
    } catch (e) {
        ddStatus(() => '❌ ' + bmErr(e), 'dm-err');
    }
}

// Xóa mục lịch sử đang chọn, hoặc xóa tất cả khi all = true.
async function ddHistDelete(all) {
    const idx = ddHistIndex();
    const targets = all ? idx : idx.filter(e => e.id === byId('ddHistSelect').value);
    if (!targets.length) return;
    const msg = all ? L('Delete all ' + targets.length + ' saved comparison(s)?', 'Xóa hết ' + targets.length + ' lần so sánh đã lưu?') : L('Delete this saved comparison?\n' + ddHistLabel(targets[0]), 'Xóa lần so sánh đã lưu này?\n' + ddHistLabel(targets[0]));
    if (!window.confirm(msg)) return;
    for (const item of targets) {
        await ddHistRemoveData(item.id);
        if (ddState.histId === item.id) ddState.histId = null;
    }
    ddHistWriteIndex(idx.filter(e => !targets.includes(e)));
    ddHistRefreshUI();
    ddStatus(() => '✅ ' + L('Deleted ', 'Đã xóa ') + targets.length + L(' saved comparison(s).', ' lần so sánh đã lưu.'), 'dm-ok');
}
