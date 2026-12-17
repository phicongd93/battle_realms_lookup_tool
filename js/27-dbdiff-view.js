// ======================================================================
// MODULE: dbdiff-view — Tab 4 — Hiển thị so sánh database
// Văn bản, bộ lọc, bảng kết quả và xuất CSV của tab so sánh database.
// Phụ thuộc: brx-dbdiff, multiselect
// ======================================================================

// ----------------------------------------------------------------------
// Hằng và trạng thái
// ----------------------------------------------------------------------

// Tab so sánh database: nạp 2 file database (cũ/mới), liệt kê mọi khác biệt, có bộ lọc + xuất CSV. Phần tính toán nằm ở module brx-dbdiff.
// Các loại khác biệt theo thứ tự hiển thị.
const DD_TYPES = ['changed', 'rowAdded', 'rowRemoved', 'colAdded', 'colRemoved', 'sheetAdded', 'sheetRemoved'];

// Class CSS badge theo loại khác biệt.
const DD_TYPE_CLASS = { changed: 't-changed', rowAdded: 't-add', colAdded: 't-add', sheetAdded: 't-add', rowRemoved: 't-del', colRemoved: 't-del', sheetRemoved: 't-del' };

// Trạng thái tab so sánh database: kết quả, danh sách đã lọc, trang, kiểu sắp xếp, lịch sử...
const ddState = { result: null, page: 1, pageSize: 100, running: false, filtered: [], timer: null, sheetsOpen: false, sortRev: false, histId: null, histTimer: null };

// Các cột có thể chọn để tìm nhanh.
const DD_COLS = ['sheet', 'obj', 'field', 'old', 'new'];

// ----------------------------------------------------------------------
// Văn bản theo ngôn ngữ
// ----------------------------------------------------------------------

// Tiêu đề cột của bảng chi tiết khác biệt (sheet, đối tượng, trường, giá trị cũ/mới).
function ddColText(c) {
    switch (c) {
        case 'sheet': return 'Sheet';
        case 'obj': return L('Object', 'Đối tượng');
        case 'field': return L('Field', 'Trường');
        case 'old': return L('Old value', 'Giá trị cũ');
        default: return L('New value', 'Giá trị mới');
    }
}

// Nhãn loại khác biệt theo ngôn ngữ.
function ddTypeText(t) {
    switch (t) {
        case 'changed': return L('Value changed', 'Đổi giá trị');
        case 'rowAdded': return L('Row added', 'Thêm hàng');
        case 'rowRemoved': return L('Row removed', 'Bỏ hàng');
        case 'colAdded': return L('Column added', 'Thêm cột');
        case 'colRemoved': return L('Column removed', 'Bỏ cột');
        case 'sheetAdded': return L('Sheet added', 'Thêm sheet');
        default: return L('Sheet removed', 'Bỏ sheet');
    }
}

// Nhãn trường (cột) của bản ghi theo ngôn ngữ, lấy từ file quy tắc nếu có.
function ddFieldText(r) {
    if (!r.fieldLabel) return '';
    return currentLang === 'vi' ? (r.fieldLabel.vi || r.fieldLabel.en) : (r.fieldLabel.en || r.fieldLabel.vi);
}

// Dựng lại các <option> của 1 ô chọn, giữ giá trị đang chọn nếu còn.
function ddSetOptions(id, pairs) {
    const sel = byId(id);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = '';
    pairs.forEach(p => {
        const o = document.createElement('option');
        o.value = p[0]; o.textContent = p[1];
        sel.appendChild(o);
    });
    if (pairs.some(p => p[0] === prev)) sel.value = prev;
}

// Dựng danh sách sheet có khác biệt và danh sách trường (cột) xuất hiện trong kết quả -> 2 ô dropdown checkbox.
function ddRebuildSheetSelect() {
    const res = ddState.result;
    msSetOptions('ddFSheet', res ? res.sheets.filter(s => s.total > 0).map(s => [s.sheet, s.sheet + ' (' + s.total + ')']) : []);
    const cnt = {};
    if (res) res.records.forEach(r => { if (r.field) cnt[r.field] = (cnt[r.field] || 0) + 1; });
    msSetOptions('ddFField', Object.keys(cnt).sort((a, b) => a.localeCompare(b)).map(k => [k, k + ' (' + cnt[k] + ')']));
}

// Cập nhật mọi nhãn/tùy chọn tĩnh của tab 4 (và bộ lọc) theo ngôn ngữ.
function renderDbDiffTexts() {
    const set = (id, txt) => { const e = byId(id); if (e) e.textContent = txt; };
    set('lblDdOld', L('1. OLD game database (.xlsx):', '1. Database game CŨ (.xlsx):'));
    set('lblDdNew', L('2. NEW game database (.xlsx):', '2. Database game MỚI (.xlsx):'));
    set('lblDdRules', L('3. Rules file (optional: names & labels):', '3. File quy tắc (tùy chọn: tên & nhãn):'));
    set('ddRunBtn', ddState.running ? L('⏳ Comparing...', '⏳ Đang so sánh...') : L('🧾 Compare', '🧾 So sánh'));
    set('lblDdGroup', L('1. Sheet Group:', '1. Nhóm sheet:'));
    set('lblDdSheet', L('2. Sheet:', '2. Sheet:'));
    set('lblDdField', L('3. Field:', '3. Trường:'));
    set('lblDdValKind', L('4. Value Kind:', '4. Kiểu giá trị:'));
    set('lblDdDir', L('5. Direction:', '5. Chiều thay đổi:'));
    set('lblDdMinPct', L('6. Min Change (%):', '6. Lệch tối thiểu (%):'));
    set('lblDdType', L('7. Change Type:', '7. Loại thay đổi:'));
    set('lblDdSort', L('8. Sort:', '8. Sắp xếp:'));
    set('lblDdKeyword', L('9. Quick Search:', '9. Tìm nhanh:'));
    ddSetOptions('ddFGroup', [['ALL', L('All Sheets', 'Tất cả sheet')], ['PLAYER', L('Player-Relevant Only', 'Chỉ sheet quan trọng với người chơi')], ['OTHER', L('Other Sheets', 'Sheet khác')]]);
    ddSetOptions('ddFValKind', [['ALL', L('All', 'Tất cả')], ['NUM', L('Numeric Changes Only', 'Chỉ thay đổi số')], ['TEXT', L('Text Changes Only', 'Chỉ thay đổi chữ')]]);
    ddSetOptions('ddFDir', [['ALL', L('All', 'Tất cả')], ['UP', L('▲ Increased', '▲ Tăng')], ['DOWN', L('▼ Decreased', '▼ Giảm')]]);
    ddSetOptions('ddFSort', [['DEFAULT', L('Sheet Order (Default)', 'Theo thứ tự sheet (mặc định)')], ['PCT', L('Largest % Change First', 'Lệch % lớn nhất trước')]]);
    msSetOptions('ddFType', DD_TYPES.map(t => [t, ddTypeText(t)]));
    msSetOptions('ddFSearchCols', DD_COLS.map(c => [c, ddColText(c)]));
    ddSyncSortRev();
    set('lblDdHist', L('Saved comparisons:', 'Các lần so sánh đã lưu:'));
    set('ddHistRestore', '↩️ ' + L('Restore', 'Khôi phục'));
    set('ddHistDel', '🗑️ ' + L('Delete', 'Xóa'));
    set('ddHistClear', '🗑️ ' + L('Delete all', 'Xóa hết'));
    ddHistRefreshUI();
    const k = byId('ddFKeyword');
    if (k) k.placeholder = L('e.g. Archer 0.75', 'vd Archer 0.75');
    ddRebuildSheetSelect();
    ddRefreshStatus();
}

// Ghi chú của engine là đối tượng có cấu trúc (để dịch theo ngôn ngữ hiện tại); chuỗi thường giữ nguyên.
function ddNoteText(n) {
    if (typeof n === 'string') return n;
    if (n && n.kind === 'same') return L('The two files look identical (same name, size, and date).', 'Hai file có vẻ giống nhau (cùng tên, kích thước và ngày sửa).');
    if (n && n.kind === 'dup') {
        const side = n.side === 'old' ? L('old', 'CŨ') : L('new', 'MỚI');
        const k = n.key ? ' "' + n.key + '"' : '';
        return n.sheet + ': ' + L(
            n.n + ' value(s) in key column' + k + ' appear more than once in the ' + side + ' file (the rows themselves may differ). They are numbered by order of appearance (e.g. 181, 181#2) and each row is still compared.',
            n.n + ' giá trị ở cột khóa' + k + ' bị trùng lặp trong file ' + side + ' (dữ liệu ở các cột khác có thể khác nhau). Chúng được đánh số theo thứ tự xuất hiện (vd 181, 181#2) và từng dòng vẫn được so sánh.');
    }
    return String(n);
}

// Văn bản "N hàng" / "N ô có dữ liệu" của bản ghi thêm/bỏ sheet/cột (engine chỉ lưu số + loại, dịch ở đây).
function ddSideText(r, side) {
    const n = side === 'old' ? r.oldN : r.newN;
    if (!r.cu || n === undefined) return side === 'old' ? r.oldD : r.newD;
    return r.cu === 'rows' ? L(n + ' rows', n + ' hàng') : L(n + ' non-empty cells', n + ' ô có dữ liệu');
}

// Ghi trạng thái của tab 4; msg là chuỗi hoặc hàm trả chuỗi (hàm được nhớ lại để vẽ lại khi đổi ngôn ngữ).
function ddStatus(msg, cls) {
    ddState.statusMsg = msg; ddState.statusCls = cls || '';
    ddRefreshStatus();
}

// Vẽ lại dòng trạng thái của tab 4.
function ddRefreshStatus() {
    const el = byId('ddStatus');
    if (!el) return;
    const m = ddState.statusMsg;
    el.className = 'dm-status ' + (ddState.statusCls || '');
    el.textContent = typeof m === 'function' ? m() : (m || '');
}

// Nút đảo thứ tự (ô 8): trạng thái ddState.sortRev; tooltip mô tả rõ tiêu chí đảo ngược theo kiểu sắp xếp đang chọn.
function ddSyncSortRev() {
    const b = byId('ddFSortRev');
    if (!b) return;
    const pct = (byId('ddFSort') ? byId('ddFSort').value : 'DEFAULT') === 'PCT';
    const tip = pct
        ? (ddState.sortRev ? L('Order reversed: smallest % change first. Click to restore.', 'Đang đảo: lệch % nhỏ nhất trước. Nhấp để trả lại.') : L('Reverse order: smallest % change first', 'Đảo thứ tự: lệch % nhỏ nhất trước'))
        : (ddState.sortRev ? L('Order reversed: last sheet first. Click to restore.', 'Đang đảo: sheet cuối trước. Nhấp để trả lại.') : L('Reverse order: last sheet first', 'Đảo thứ tự: sheet cuối trước'));
    b.classList.toggle('active', ddState.sortRev);
    b.setAttribute('aria-pressed', String(ddState.sortRev));
    b.title = tip;
    b.setAttribute('aria-label', tip);
}

// ----------------------------------------------------------------------
// Đọc và áp dụng bộ lọc
// ----------------------------------------------------------------------

// Đọc giá trị mọi ô lọc của tab 4 thành một đối tượng.
function ddReadFilters() {
    const v = id => (byId(id) ? byId(id).value : '');
    const minPct = parseFloat(v('ddFMinPct'));
    return {
        sheets: msGet('ddFSheet'), group: v('ddFGroup') || 'ALL', types: msGet('ddFType'),
        fields: msGet('ddFField'), cols: msGet('ddFSearchCols'),
        kw: v('ddFKeyword').trim().toLowerCase().split(/\s+/).filter(Boolean),
        valKind: v('ddFValKind') || 'ALL', dir: v('ddFDir') || 'ALL',
        minPct: isFinite(minPct) && minPct > 0 ? minPct : 0, sort: v('ddFSort') || 'DEFAULT', rev: !!ddState.sortRev
    };
}

// Kiểm tra bản ghi có chứa đủ tất cả từ khóa trong các cột được chọn hay không; văn bản chữ thường của từng cột được cache trên bản ghi (r._hc) để lọc nhanh.
function ddMatchKw(r, cols, kws) {
    if (!r._hc) {
        r._hc = {
            sheet: String(r.sheet).toLowerCase(),
            obj: ((r.keyDisp || '') + ' ' + (r.label || '')).toLowerCase(),
            field: ((r.field || '') + ' ' + (r.fieldLabel ? r.fieldLabel.en + ' ' + r.fieldLabel.vi : '')).toLowerCase(),
            old: String(ddSideText(r, 'old') || '').toLowerCase(),
            'new': String(ddSideText(r, 'new') || '').toLowerCase()
        };
    }
    const targetCols = cols.length ? cols : DD_COLS;
    // Mỗi từ khóa phải xuất hiện ở ít nhất một trong các cột được chọn; dừng ngay khi có 1 từ không khớp
    return kws.every(w => targetCols.some(c => r._hc[c].indexOf(w) >= 0));
}

// Lọc rồi sắp xếp danh sách bản ghi khác biệt theo điều kiện trong Bộ lọc nhanh (sheet, nhóm liên quan người chơi, loại, trường, từ khóa, kiểu giá trị, chiều thay đổi, % tối thiểu).
function ddApplyFilters() {
    const f = ddReadFilters();
    const isNum = r => r.type === 'changed' && r.num;

    // Dùng Set để tra cứu O(1) (kết quả có thể lên tới hàng chục nghìn dòng)
    const sheetSet = f.sheets.length ? new Set(f.sheets) : null;
    const typeSet = f.types.length ? new Set(f.types) : null;
    const fieldSet = f.fields.length ? new Set(f.fields) : null;

    let arr = ddState.result.records.filter(r => {
        if (sheetSet && !sheetSet.has(r.sheet)) return false;
        if (f.group === 'PLAYER' && !r.priority) return false;
        if (f.group === 'OTHER' && r.priority) return false;
        if (typeSet && !typeSet.has(r.type)) return false;
        if (fieldSet && !fieldSet.has(r.field)) return false;
        if (f.kw.length && !ddMatchKw(r, f.cols, f.kw)) return false;
        if (f.valKind === 'NUM' && !isNum(r)) return false;
        if (f.valKind === 'TEXT' && !(r.type === 'changed' && !r.num)) return false;
        if (f.dir !== 'ALL') {
            if (!isNum(r)) return false;
            if (f.dir === 'UP' && !(r.delta > 0)) return false;
            if (f.dir === 'DOWN' && !(r.delta < 0)) return false;
        }
        if (f.minPct > 0) {
            if (!isNum(r)) return false;
            if (r.pct !== null && Math.abs(r.pct) < f.minPct) return false;
        }
        return true;
    });
    if (f.sort === 'PCT') {
        // Mặc định: lệch % lớn nhất trước; đảo: nhỏ nhất trước. Bản ghi không phải thay đổi số luôn nằm cuối ở cả hai chiều; % "từ 0" (null) coi là lớn nhất.
        const w = r => (isNum(r) ? (r.pct === null ? Infinity : Math.abs(r.pct)) : null);
        arr = arr.map((r, i) => [r, i]).sort((a, b) => {
            const x = w(a[0]), y = w(b[0]);
            if (x === null && y === null) return a[1] - b[1];
            if (x === null) return 1;
            if (y === null) return -1;
            if (x !== y) return f.rev ? x - y : y - x;
            return a[1] - b[1];
        }).map(x => x[0]);
    } else if (f.rev) {
        // Đảo thứ tự theo sheet (sheet cuối trước); trong cùng 1 sheet giữ nguyên thứ tự gốc cho dễ đọc
        arr = arr.map((r, i) => [r, i]).sort((a, b) => (b[0].sheetIdx - a[0].sheetIdx) || (a[1] - b[1])).map(x => x[0]);
    }
    return arr;
}

// ----------------------------------------------------------------------
// Vẽ kết quả
// ----------------------------------------------------------------------

// HTML của một giá trị ô: dấu ∅ nếu rỗng, ngược lại đã thoát ký tự.
function ddVal(s) { return s === '' || s == null ? '<span class="dd-empty">∅</span>' : escHtml(s); }

// HTML cột "Thay đổi" (mũi tên, số chênh và %) của bản ghi số.
function ddChangeHtml(r) {
    if (!(r.type === 'changed' && r.num)) return '<span class="dd-empty">—</span>';
    const d = Math.round(r.delta * 1e4) / 1e4;
    const up = d > 0;
    const cls = up ? 'dd-up' : 'dd-down';
    const arrow = up ? '▲' : (d < 0 ? '▼' : '=');
    const pct = r.pct === null ? L('(from 0)', '(từ 0)') : ((r.pct > 0 ? '+' : '') + (Math.round(r.pct * 10) / 10) + '%');
    return '<span class="' + cls + '">' + arrow + ' ' + (d > 0 ? '+' : '') + d + '</span><span class="dd-sub">' + pct + '</span>';
}

// HTML một dòng của bảng chi tiết khác biệt (có data-label cho chế độ thẻ trên mobile dọc).
function ddRowHtml(r) {
    const field = r.field ? (ddFieldText(r) ? escHtml(ddFieldText(r)) + '<span class="dd-sub">' + escHtml(r.field) + '</span>' : escHtml(r.field)) : '<span class="dd-empty">—</span>';
    const obj = r.keyDisp ? escHtml(r.keyDisp) + (r.label ? '<span class="dd-sub">' + escHtml(r.label) + '</span>' : '') : '<span class="dd-empty">—</span>';
    // data-label: nhãn cột, chỉ hiện khi mỗi dòng được vẽ thành 1 thẻ (mobile <= 640px)
    const lb = s => ' data-label="' + escHtml(s) + '"';
    return '<tr><td' + lb('Sheet') + '>' + escHtml(r.sheet) + '</td><td' + lb(L('Object', 'Đối tượng')) + '>' + obj + '</td><td' + lb(L('Field', 'Trường')) + '>' + field + '</td>' +
        '<td class="dd-val dd-old"' + lb(L('Old value', 'Giá trị cũ')) + '>' + ddVal(ddSideText(r, 'old')) + '</td><td class="dd-val dd-new"' + lb(L('New value', 'Giá trị mới')) + '>' + ddVal(ddSideText(r, 'new')) + '</td>' +
        '<td class="dd-num"' + lb(L('Change', 'Thay đổi')) + '>' + ddChangeHtml(r) + '</td><td' + lb(L('Type', 'Loại')) + '><span class="dd-badge ' + DD_TYPE_CLASS[r.type] + '">' + escHtml(ddTypeText(r.type)) + '</span></td></tr>';
}

// Khóa bộ lọc tab 4 khi chưa có dữ liệu so sánh.
function syncDbDiffControlsState() {
    const disable = !ddState.result;
    const lockTip = L(
        'Locked: load and compare two database files (or restore from history) to use filters.',
        'Đang khóa: hãy nạp và so sánh 2 file database (hoặc khôi phục từ lịch sử) để dùng bộ lọc.'
    );

    // 1. Khóa các thẻ <select> và <input> của Tab 4
    ['ddFGroup', 'ddFValKind', 'ddFDir', 'ddFMinPct', 'ddFSort', 'ddFKeyword'].forEach(id => {
        const el = byId(id);
        if (!el) return;
        el.disabled = disable;
        el.title = disable ? lockTip : '';
        const grp = el.closest('.select-group');
        if (grp) grp.classList.toggle('is-locked', disable);
    });

    // 2. Khóa 4 ô dropdown checkbox (.msel) của Tab 4
    ['ddFSheet', 'ddFField', 'ddFType', 'ddFSearchCols'].forEach(id => {
        const host = byId(id);
        if (!host) return;
        host.classList.toggle('is-disabled', disable);
        const btn = host.querySelector('.msel-btn');
        if (btn) {
            btn.disabled = disable;
            if (disable) btn.title = lockTip;
            else msRender(id); // Khôi phục tooltip danh sách đã chọn
        }
        if (disable && msOpenId === id) msClose();
    });

    // 3. Khóa nút đảo thứ tự (⇅)
    const revBtn = byId('ddFSortRev');
    if (revBtn) {
        revBtn.disabled = disable;
        if (disable) revBtn.title = lockTip;
        else ddSyncSortRev(); // Khôi phục tooltip hướng sắp xếp
    }
}

// Chỉ vẽ lại vùng danh sách chi tiết (#ddListCard) khi lật trang hoặc đổi số dòng/trang (giữ nguyên phần Tổng quan phía trên).
function renderDbDiffPageOnly() {
    const listCard = byId('ddListCard');
    const res = ddState.result;
    if (!listCard || !res) return;

    const arr = ddState.filtered;
    const total = arr.length;
    const pages = Math.max(1, Math.ceil(total / ddState.pageSize));
    if (ddState.page > pages) ddState.page = pages;
    if (ddState.page < 1) ddState.page = 1;
    const start = (ddState.page - 1) * ddState.pageSize;
    const slice = arr.slice(start, start + ddState.pageSize);
    const allCount = res.records.length;

    let h = '<div class="dd-toolbar"><div class="dd-grp"><strong>' + escHtml(L('Showing ', 'Hiển thị ')) + (total ? (start + 1) + '–' + (start + slice.length) : 0) + escHtml(L(' of ', ' trong ')) + total + '</strong>' +
        (total !== allCount ? '<span class="counter-detail">(' + escHtml(L('filtered from ', 'lọc từ ')) + allCount + ')</span>' : '') + '</div>' +
        '<div class="dd-grp"><label for="ddPageSize" style="margin:0;">' + escHtml(L('Rows per page:', 'Số dòng/trang:')) + '</label><select id="ddPageSize">' +
        [50, 100, 250, 500].map(n => '<option value="' + n + '"' + (n === ddState.pageSize ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' +
        '<button type="button" class="dd-btn" data-dd-page="first"' + (ddState.page <= 1 ? ' disabled' : '') + '>«</button>' +
        '<button type="button" class="dd-btn" data-dd-page="prev"' + (ddState.page <= 1 ? ' disabled' : '') + '>‹</button>' +
        '<span class="counter-detail">' + ddState.page + ' / ' + pages + '</span>' +
        '<button type="button" class="dd-btn" data-dd-page="next"' + (ddState.page >= pages ? ' disabled' : '') + '>›</button>' +
        '<button type="button" class="dd-btn" data-dd-page="last"' + (ddState.page >= pages ? ' disabled' : '') + '>»</button>' +
        '<button type="button" class="dd-btn" id="ddExportBtn"' + (total ? '' : ' disabled') + '>⬇️ ' + escHtml(L('Export CSV', 'Xuất CSV')) + '</button></div></div>';

    if (!total) {
        h += '<div class="no-attacker-msg">' + escHtml(allCount ? L('No differences match the current filters.', 'Không có khác biệt nào khớp bộ lọc hiện tại.') : L('The two databases are identical.', 'Hai database giống hệt nhau.')) + '</div>';
    } else {
        h += '<div class="dd-table-wrap dd-rows-wrap"><table class="stats-table dd-table dd-rows"><thead><tr><th>Sheet</th><th>' + escHtml(L('Object', 'Đối tượng')) + '</th><th>' + escHtml(L('Field', 'Trường')) + '</th><th>' + escHtml(L('Old value', 'Giá trị cũ')) + '</th><th>' + escHtml(L('New value', 'Giá trị mới')) + '</th><th class="dd-num">' + escHtml(L('Change', 'Thay đổi')) + '</th><th>' + escHtml(L('Type', 'Loại')) + '</th></tr></thead><tbody>' +
            slice.map(ddRowHtml).join('') + '</tbody></table></div>' +
            '<div class="dd-legend">' + escHtml(L('▲ increased, ▼ decreased (a higher number is not always a buff, e.g. costs). Object = row key (with its enum name when a rules file is loaded).', '▲ tăng, ▼ giảm (số cao hơn không phải lúc nào cũng là buff, vd chi phí). Đối tượng = khóa hàng (kèm tên enum khi có file quy tắc).')) + '</div>';
    }
    listCard.innerHTML = h;
}

// Vẽ kết quả tab 4: thẻ Tổng quan (chip theo loại, ghi chú, bảng theo sheet) và danh sách chi tiết; thẻ Tổng quan chỉ dựng lại khi cần (xem chú thích bên trong).
function renderDbDiff() {
    syncDbDiffControlsState();

    const out = byId('dbDiffOutput');
    if (!out) return;
    const res = ddState.result;
    if (!res) {
        out.innerHTML = '<div class="no-attacker-msg">' + escHtml(L('Choose the old and new database files, then click Compare.', 'Hãy chọn file database cũ và mới rồi bấm So sánh.')) + '</div>';
        return;
    }

    const f = ddReadFilters();
    ddState.filtered = ddApplyFilters();
    const allCount = res.records.length;

    // Chỉ dựng lại thẻ Tổng quan khi nạp kết quả so sánh mới hoặc đổi ngôn ngữ
    const overviewSig = currentLang + '|' + res.fileNames.old + '|' + res.fileNames.new + '|' + allCount;
    let overviewCard = byId('ddOverviewCard');
    if (!overviewCard || overviewCard.dataset.sig !== overviewSig) {
        let oh = '<div class="target-card" id="ddOverviewCard" data-sig="' + escHtml(overviewSig) + '"><div class="target-header"><div><span class="target-name">🧾 ' + escHtml(L('Database changes', 'Thay đổi database')) + '</span></div>' +
            '<div class="counter-detail" style="text-align:right;">' + escHtml(res.fileNames.old) + ' → <strong>' + escHtml(res.fileNames.new) + '</strong><br>' +
            res.oldSheetCount + ' → ' + res.newSheetCount + escHtml(L(' sheets', ' sheet')) + '</div></div>';

        oh += '<div class="dd-chips"><button type="button" class="dd-chip" data-dd-type="ALL">' + escHtml(L('All', 'Tất cả')) + '<span class="dd-n">' + allCount + '</span></button>';
        DD_TYPES.forEach(t => {
            if (!res.counts[t]) return;
            oh += '<button type="button" class="dd-chip" data-dd-type="' + t + '">' + escHtml(ddTypeText(t)) + '<span class="dd-n">' + res.counts[t] + '</span></button>';
        });
        oh += '</div>';

        // Ghi chú tổng quan: ghi chú của engine + cảnh báo thiếu file quy tắc / sheet chỉ có ở một bên (hiện tối đa 12).
        const notes = res.notes.slice();
        if (!res.rulesUsed) notes.push(L('No rules file: values are shown as raw numeric codes and no sheet is marked player-relevant.', 'Không có file quy tắc: giá trị hiển thị dạng mã số và không sheet nào được đánh dấu quan trọng.'));
        if (res.sheets.some(s => s.onlyIn === 'old')) notes.push(L('Sheets only in the OLD file: ', 'Sheet chỉ có ở file CŨ: ') + res.sheets.filter(s => s.onlyIn === 'old').map(s => s.sheet).join(', '));
        if (res.sheets.some(s => s.onlyIn === 'new')) notes.push(L('Sheets only in the NEW file: ', 'Sheet chỉ có ở file MỚI: ') + res.sheets.filter(s => s.onlyIn === 'new').map(s => s.sheet).join(', '));
        if (notes.length) oh += '<div class="dm-warn"><ul>' + notes.slice(0, 12).map(n => '<li>' + escHtml(ddNoteText(n)) + '</li>').join('') + (notes.length > 12 ? '<li>…</li>' : '') + '</ul></div>';

        // Bảng tóm tắt theo sheet (chỉ sheet có khác biệt); nhấp một dòng để lọc theo sheet.
        const changedSheets = res.sheets.filter(s => s.total > 0);
        oh += '<details class="dd-details" id="ddSheetsDetails"' + (ddState.sheetsOpen ? ' open' : '') + '><summary>' + escHtml(L('Summary by sheet', 'Tóm tắt theo sheet')) + ' (' + changedSheets.length + ')</summary>' +
            '<div class="dm-hint">' + escHtml(L('Click a row to filter by that sheet.', 'Nhấp vào một dòng để lọc theo sheet đó.')) + '</div>' +
            (changedSheets.some(s => s.onlyIn) ? '<div class="dm-hint">' + escHtml(L('Σ = sum of the columns, plus 1 "Sheet added" / "Sheet removed" record for each sheet marked "New sheet" / "Removed sheet" (that record has no column of its own).', 'Σ = tổng các cột, cộng thêm 1 bản ghi "Thêm sheet" / "Bỏ sheet" cho mỗi sheet có nhãn "Sheet mới" / "Sheet bị bỏ" (bản ghi này không có cột riêng).')) + '</div>' : '') +
            '<div class="dd-table-wrap"><table class="stats-table dd-table dd-sum"><thead><tr><th>Sheet</th><th class="dd-num">' + escHtml(ddTypeText('changed')) + '</th><th class="dd-num">' + escHtml(ddTypeText('rowAdded')) + '</th><th class="dd-num">' + escHtml(ddTypeText('rowRemoved')) + '</th><th class="dd-num">' + escHtml(ddTypeText('colAdded')) + '</th><th class="dd-num">' + escHtml(ddTypeText('colRemoved')) + '</th><th class="dd-num">Σ</th></tr></thead><tbody>' +
            changedSheets.map(s => '<tr class="dd-sheet-row" data-dd-sheet="' + escHtml(s.sheet) + '"><td>' + escHtml(s.sheet) + (s.priority ? ' ⭐' : '') + (s.onlyIn === 'new' ? ' <span class="dd-badge t-add">' + escHtml(L('New sheet', 'Sheet mới')) + '</span>' : (s.onlyIn === 'old' ? ' <span class="dd-badge t-del">' + escHtml(L('Removed sheet', 'Sheet bị bỏ')) + '</span>' : '')) + '</td><td class="dd-num">' + s.changed + '</td><td class="dd-num">' + s.rowAdded + '</td><td class="dd-num">' + s.rowRemoved + '</td><td class="dd-num">' + s.colAdded + '</td><td class="dd-num">' + s.colRemoved + '</td><td class="dd-num"><strong>' + s.total + '</strong></td></tr>').join('') +
            '</tbody></table></div></details></div>';

        out.innerHTML = oh + '<div class="target-card" id="ddListCard" style="margin-top:20px;"></div>';
        overviewCard = byId('ddOverviewCard');
    }

    // Đồng bộ trạng thái active trên các nút chip mà không cần dựng lại DOM thẻ Tổng quan
    overviewCard.querySelectorAll('.dd-chip').forEach(chip => {
        const ty = chip.getAttribute('data-dd-type');
        const isActive = ty === 'ALL' ? f.types.length === 0 : (f.types.length === 1 && f.types[0] === ty);
        chip.classList.toggle('active', isActive);
    });

    // Chỉ cập nhật lại bảng danh sách chi tiết bên dưới
    renderDbDiffPageOnly();
}

// ----------------------------------------------------------------------
// Xuất CSV
// ----------------------------------------------------------------------

// Thoát một ô CSV (bao trong "..." và nhân đôi dấu ").
function ddCsvCell(s) { return '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"'; }

// Xuất các bản ghi đã lọc ra file CSV (UTF-8 có BOM) và tải về.
function ddExportCsv() {
    const rows = ddState.filtered;
    if (!rows.length) return;
    const head = ['Sheet', 'Key', 'Name', 'Field', 'FieldLabel', 'Type', 'Old', 'New', 'Delta', 'DeltaPercent'];
    const lines = [head.map(ddCsvCell).join(',')];
    rows.forEach(r => {
        lines.push([r.sheet, r.keyDisp, r.label, r.field, ddFieldText(r), r.type, ddSideText(r, 'old'), ddSideText(r, 'new'),
            (r.type === 'changed' && r.num) ? Math.round(r.delta * 1e6) / 1e6 : '',
            (r.type === 'changed' && r.num && r.pct !== null) ? Math.round(r.pct * 100) / 100 : ''].map(ddCsvCell).join(','));
    });
    const d = new Date(), p = n => String(n).padStart(2, '0');
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'battle_realms_db_diff_' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}
