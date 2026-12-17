// ======================================================================
// MODULE: data-modal — Hộp thoại Dữ liệu
// Nạp .xlsx, xem trước, áp dụng, xóa bộ dữ liệu.
// Phụ thuộc: datasets, brx-units
// ======================================================================

// ----------------------------------------------------------------------
// Trạng thái và văn bản
// ----------------------------------------------------------------------

// Kết quả đọc Excel đang xem trước (vẽ lại khi đổi ngôn ngữ).
let dmLastRes = null;

// Nội dung/lớp CSS của dòng trạng thái hộp thoại Dữ liệu (chuỗi hoặc hàm trả chuỗi).
let dmStatusMsg = '', dmStatusCls = '';

// Đặt trạng thái hộp thoại Dữ liệu và vẽ lại.
function dmSetStatus(msg, cls) { dmStatusMsg = msg; dmStatusCls = cls || ''; dmRefreshStatus(); }

// Vẽ lại dòng trạng thái của hộp thoại Dữ liệu.
function dmRefreshStatus() {
    const el = byId('dmStatus');
    if (!el) return;
    el.className = 'dm-status ' + dmStatusCls;
    el.textContent = typeof dmStatusMsg === 'function' ? dmStatusMsg() : dmStatusMsg;
}

// Cập nhật toàn bộ văn bản hộp thoại Dữ liệu theo ngôn ngữ, danh sách bộ dữ liệu và cảnh báo dung lượng.
function renderDataModalTexts() {
    const set = (id, txt) => { const e = byId(id); if (e) e.textContent = txt; };
    set('dataBtn', L('🗄️ Data', '🗄️ Dữ liệu'));
    set('dmTitle', L('🗄️ Game data', '🗄️ Dữ liệu game'));
    set('dmActiveLabel', L('Dataset in use:', 'Bộ dữ liệu đang dùng:'));
    set('dmLoadTitle', L('Load / update from Excel', 'Nạp / cập nhật từ Excel'));
    set('dmDbLabel', L('1. Game database (e.g. Battle_Realms.xlsx):', '1. File database game (vd Battle_Realms.xlsx):'));
    set('dmRulesLabel', L('2. Rules file (e.g. Battle_Realms_Rules.xlsx):', '2. File quy tắc (vd Battle_Realms_Rules.xlsx):'));
    set('dmRulesLink', L('⬇️ Download Rules file', '⬇️ Tải file quy tắc (Rules)'));
    const rl = byId('dmRulesLink'); if (rl) rl.title = L('Opens the Google Drive folder in a new tab', 'Mở thư mục Google Drive trong tab mới');
    set('dmReadBtn', L('📖 Read & preview', '📖 Đọc & xem trước'));
    set('dmDelTitle', L('Delete datasets', 'Xóa bộ dữ liệu'));
    set('dmDelExportTxt', L('Also export a new HTML file without them (required to remove arrays inside the HTML source)', 'Đồng thời xuất file HTML mới không còn các mảng đó (cần để xóa hẳn mảng nằm trong mã nguồn HTML)'));
    set('dmDelBtn', L('🗑️ Delete selected', '🗑️ Xóa các mục đã chọn'));
    set('dmDelHint', L('Select the datasets to delete (the original RAW_UNITS cannot be deleted). Remembered arrays are removed at once; arrays inside the HTML source are hidden and dropped from the next exported HTML file.', 'Đánh dấu các bộ dữ liệu muốn xóa (mảng gốc RAW_UNITS không xóa được). Mảng đã ghi nhớ sẽ bị xóa ngay; mảng nằm trong mã nguồn HTML sẽ được ẩn đi và loại bỏ khỏi file HTML xuất lần sau.'));
    const warnEl = byId('dmDelSizeWarn');
    if (warnEl) {
        warnEl.style.display = BR_DATASETS.length >= 4 ? '' : 'none';
        warnEl.textContent = L(
            '⚠️ Tip: You have many saved datasets; deleting unused ones helps reduce file size and RAM usage.',
            '⚠️ Mẹo: Bạn đang lưu nhiều bộ dữ liệu; hãy xóa bớt các bản cũ không dùng để giảm dung lượng file và tiết kiệm RAM.'
        );
    }
    set('dmModeTitle', L('Save the new dataset:', 'Lưu bộ dữ liệu mới:'));
    set('dmOptRememberTxt', L('Remember in this browser', 'Ghi nhớ trong trình duyệt'));
    set('dmOptExportTxt', L('Export a new HTML file (keeps all old arrays)', 'Xuất file HTML mới (giữ lại mọi mảng cũ)'));
    set('dmOptBothTxt', L('Both', 'Cả hai'));
    set('dmApplyBtn', L('✅ Load data', '✅ Nạp dữ liệu'));
    set('dmHint', L('The new dataset is used immediately; older arrays (RAW_UNITS, UPDATE...) are always kept.', 'Bộ dữ liệu mới được dùng ngay; các mảng cũ (RAW_UNITS, UPDATE...) luôn được giữ lại.'));
    set('dmLegendHint', L('Symbols: 📄 = embedded in HTML; 💾 = remembered in browser; * = temporary (lost on page reload).', 'Ký hiệu: 📄 = có sẵn trong file HTML; 💾 = đã lưu trong trình duyệt; * = tạm thời (mất khi tải lại trang).'));
    refreshDatasetSelect();
    dmRefreshStatus();
    if (dmLastRes && pendingUpdate) renderPreview(dmLastRes);
}

// Dựng lại ô chọn bộ dữ liệu đang dùng (📄 trong HTML, 💾 đã ghi nhớ, * tạm thời) và danh sách xóa.
function refreshDatasetSelect() {
    const sel = byId('dmActiveSelect');
    if (!sel) return;
    sel.innerHTML = '';
    BR_DATASETS.forEach(d => {
        const o = document.createElement('option');
        o.value = d.key;
        o.textContent = d.label + '  —  ' + d.key + ' (' + d.units.length + ')' + (d.inSource ? '  📄' : (d.persist ? '  💾' : '  *'));
        sel.appendChild(o);
    });
    sel.value = activeDatasetKey;
    renderDeleteList();
}

// ----------------------------------------------------------------------
// Xóa bộ dữ liệu
// ----------------------------------------------------------------------

// Thông báo của khối xóa bộ dữ liệu.
let dmDelMsg = '', dmDelCls = '';

// Danh sách tick để xóa (mọi bộ trừ RAW_UNITS); giữ các mục đang tick khi vẽ lại (vd đổi ngôn ngữ).
function renderDeleteList() {
    const box = byId('dmDelBox'), sep = byId('dmDelSep'), list = byId('dmDelList');
    if (!box || !list) return;
    const ticked = new Set(Array.from(list.querySelectorAll('input:checked')).map(i => i.value));
    const items = BR_DATASETS.filter(d => d.key !== 'RAW_UNITS');
    const show = items.length ? '' : 'none';
    box.style.display = show;
    if (sep) sep.style.display = show;
    list.innerHTML = items.map(d => '<label class="dm-radio"><input type="checkbox" value="' + escHtml(d.key) + '"' + (ticked.has(d.key) ? ' checked' : '') + '> <span>' +
        escHtml(d.label + '  —  ' + d.key + ' (' + d.units.length + ')') + (d.inSource ? '  📄' : (d.persist ? '  💾' : '  *')) + '</span></label>').join('');
    const st = byId('dmDelStatus');
    if (st) { st.className = 'dm-status ' + dmDelCls; st.textContent = typeof dmDelMsg === 'function' ? dmDelMsg() : dmDelMsg; }
}

// Xóa các bộ dữ liệu đã tick (trừ RAW_UNITS): bộ nằm trong mã nguồn chỉ được ẩn (hiddenDatasetKeys) cho tới khi xuất HTML mới; có thể xuất ngay file HTML không còn các mảng đó.
async function dmDeleteSelected() {
    const keys = Array.from(byId('dmDelList').querySelectorAll('input:checked')).map(i => i.value).filter(k => k !== 'RAW_UNITS');
    if (!keys.length) { dmDelMsg = () => L('Tick at least one dataset to delete.', 'Hãy tick ít nhất một bộ dữ liệu để xóa.'); dmDelCls = 'dm-err'; renderDeleteList(); return; }
    if (!window.confirm(L('Delete ' + keys.length + ' dataset(s)?\n' + keys.join('\n'), 'Xóa ' + keys.length + ' bộ dữ liệu?\n' + keys.join('\n')))) return;
    let srcCount = 0;
    keys.forEach(k => {
        const i = BR_DATASETS.findIndex(d => d.key === k);
        if (i < 0) return;
        if (BR_DATASETS[i].inSource) { hiddenDatasetKeys.add(k); srcCount++; }
        BR_DATASETS.splice(i, 1);
    });
    try { persistDatasets(); } catch (e) {}
    saveHiddenKeys();
    if (!BR_DATASETS.some(d => d.key === activeDatasetKey)) activateDataset(BR_DATASETS[BR_DATASETS.length - 1].key, true);
    const msgs = [];
    if (srcCount && byId('dmDelExport').checked) {
        try {
            downloadText('battle_realms_lookup_tool_' + ddmmyy(new Date()) + '.html', await buildExportHtml());
            msgs.push(L('New HTML file exported.', 'Đã xuất file HTML mới.'));
        } catch (e) { msgs.push(L('Export failed: ', 'Xuất file thất bại: ') + (e && e.message ? e.message : e)); }
    } else if (srcCount) {
        msgs.push(L('Arrays inside the HTML source are hidden; export a new HTML file to remove them for good.', 'Mảng trong mã nguồn HTML đã được ẩn; hãy xuất HTML mới để xóa hẳn.'));
    }
    dmDelMsg = () => ['✅ ' + L('Deleted ' + keys.length + ' dataset(s).', 'Đã xóa ' + keys.length + ' bộ dữ liệu.')].concat(msgs).join(' '); dmDelCls = 'dm-ok';
    byId('dmDelList').innerHTML = '';
    renderDataModalTexts();
    dmSetStatus('', '');
}

// Mở hộp thoại Dữ liệu.
function openDataModal() {
    renderDataModalTexts();
    byId('dataModal').style.display = 'flex';
}

// Đóng hộp thoại Dữ liệu.
function closeDataModal() { byId('dataModal').style.display = 'none'; }

// ----------------------------------------------------------------------
// Đọc Excel và xem trước
// ----------------------------------------------------------------------

// Xem trước kết quả đọc Excel: số đơn vị, cảnh báo, kỹ năng gây sát thương chưa xem xét (review), kỹ năng bị loại (không kích hoạt được / trùng đòn đánh chính) và bảng thay đổi so với bộ dữ liệu đang dùng.
function renderPreview(res) {
    dmLastRes = res;
    const active = BR_DATASETS.find(d => d.key === activeDatasetKey);
    const d = BRX.diffUnits(active ? active.units : [], res.units);
    const FN = { name: L('name', 'tên'), clan: L('clan', 'tộc'), melee: L('melee', 'cận chiến'), missile: L('missile', 'tầm xa'), skill: L('skill', 'kỹ năng'), c: 'Cutting', b: 'Blunt', p: 'Piercing', e: 'Explosive', m: 'Magical', f: 'Fire' };
    let h = '<div class="dm-ok">' + L('Read ', 'Đọc được ') + res.units.length + L(' units. New array: ', ' đơn vị. Mảng mới: ') + '<strong>' + escHtml(pendingUpdate.key) + '</strong></div>';
    if (res.warnings.length) {
        h += '<div class="dm-warn"><strong>⚠️ ' + L('Warnings', 'Cảnh báo') + ' (' + res.warnings.length + ')</strong><ul>' + res.warnings.map(w => '<li>' + escHtml(bm(w)) + '</li>').join('') + '</ul></div>';
    }
    if (res.review && res.review.length) {
        h += '<div class="dm-warn"><strong>🔎 ' + L('Damaging skills not reviewed yet', 'Kỹ năng gây sát thương chưa được xem xét') + ' (' + res.review.length + ')</strong><div class="dm-hint">' +
            L('To use one: put its source in SkillSource (sheet UnitMap). To skip it: add a row to sheet SkillIgnore.', 'Để dùng: ghi nguồn vào cột SkillSource (sheet UnitMap). Để bỏ qua: thêm 1 dòng vào sheet SkillIgnore.') + '</div>' +
            '<div class="dm-table-wrap"><table class="stats-table"><tr><th>ToolId</th><th>' + L('Unit', 'Đơn vị') + '</th><th>' + L('Source', 'Nguồn') + '</th><th>Ability</th><th>' + L('Type', 'Loại') + '</th></tr>' +
            res.review.map(x => '<tr><td>' + escHtml(x.id) + '</td><td>' + escHtml(x.name) + '</td><td>' + escHtml(x.src) + '</td><td>' + escHtml(x.abilityName) + ' (#' + x.abilityId + ')</td><td>' + escHtml(dmgText(x.type)) + '</td></tr>').join('') +
            '</table></div></div>';
    }
    const listBlock = (items, title, hint, lastCol) => {
        if (!items || !items.length) return '';
        return '<details class="dm-details"><summary>' + title + ' (' + items.length + ')</summary><div class="dm-hint">' + hint + '</div>' +
            '<div class="dm-table-wrap"><table class="stats-table"><tr><th>ToolId</th><th>' + L('Unit', 'Đơn vị') + '</th><th>' + L('Source', 'Nguồn') + '</th><th>Ability</th><th>' + L('Type', 'Loại') + '</th><th>' + lastCol + '</th></tr>' +
            items.map(x => '<tr><td>' + escHtml(x.id) + '</td><td>' + escHtml(x.name) + '</td><td>' + escHtml(x.src) + '</td><td>' + escHtml(x.abilityName) + ' (#' + x.abilityId + ')</td><td>' + escHtml(dmgText(x.type)) + '</td><td>' + escHtml(dmgText(bm(x.reason))) + '</td></tr>').join('') +
            '</table></div></details>';
    };
    h += listBlock(res.inactiveList, L('Skills skipped: cannot trigger', 'Kỹ năng bị loại: không đủ điều kiện kích hoạt'), L('Skipped by sheet TriggerRules. Edit the rules there if one of them is actually active.', 'Bị loại theo sheet TriggerRules. Nếu có kỹ năng thực ra vẫn hoạt động, hãy sửa quy tắc ở sheet đó.'), L('Reason', 'Lý do'));
    h += listBlock(res.skippedList, L('Skills skipped: same type as primary attack', 'Kỹ năng bị loại: cùng loại với đòn đánh chính'), L('Skipped by Settings → AutoSkipSamePrimary.', 'Bị loại theo sheet Settings → AutoSkipSamePrimary.'), L('Primary attack', 'Đòn đánh chính'));
    h += '<div><strong>' + L('Changes vs. current dataset', 'Thay đổi so với bộ đang dùng') + '</strong>: ' + d.changes.length + L(' values changed, ', ' giá trị đổi, ') + d.added.length + L(' added, ', ' thêm mới, ') + d.removed.length + L(' removed', ' bị bỏ') + '</div>';
    if (d.changes.length || d.added.length || d.removed.length) {
        h += '<div class="dm-table-wrap"><table class="stats-table"><tr><th>ID</th><th>' + L('Unit', 'Đơn vị') + '</th><th>' + L('Field', 'Trường') + '</th><th>' + L('Old', 'Cũ') + '</th><th>' + L('New', 'Mới') + '</th></tr>';
        d.changes.forEach(c => { h += '<tr><td>' + escHtml(c.id) + '</td><td>' + escHtml(c.name) + '</td><td>' + escHtml(FN[c.field] || c.field) + '</td><td>' + escHtml(['melee', 'missile', 'skill'].includes(c.field) ? dmgText(c.oldV) : c.oldV) + '</td><td><strong>' + escHtml(['melee', 'missile', 'skill'].includes(c.field) ? dmgText(c.newV) : c.newV) + '</strong></td></tr>'; });
        d.added.forEach(u => { h += '<tr><td>' + escHtml(u.id) + '</td><td>' + escHtml(u.name) + '</td><td colspan="3">' + L('(new unit)', '(đơn vị mới)') + '</td></tr>'; });
        d.removed.forEach(u => { h += '<tr><td>' + escHtml(u.id) + '</td><td>' + escHtml(u.name) + '</td><td colspan="3">' + L('(removed)', '(bị bỏ)') + '</td></tr>'; });
        h += '</table></div>';
    }
    byId('dmPreview').innerHTML = h;
}

// Đọc 2 file Excel (database + quy tắc): kiểm tra dung lượng và chữ ký, dựng đơn vị bằng BRX.buildUnits, lưu thành pendingUpdate, vẽ xem trước và hiện khung áp dụng. Lỗi file bị sửa/di chuyển được báo riêng.
async function dmReadFiles() {
    const dbF = byId('dmDbFile').files[0], ruF = byId('dmRulesFile').files[0];
    pendingUpdate = null; dmLastRes = null;
    byId('dmApplyBox').style.display = 'none';
    byId('dmPreview').innerHTML = '';
    if (!dbF || !ruF) { dmSetStatus(() => L('Please choose both files.', 'Hãy chọn đủ cả 2 file.'), 'dm-err'); return; }
    
    // Kiểm tra dung lượng file:
    const sizeErr = checkXlsxFile(dbF) || checkXlsxFile(ruF);
    if (sizeErr) { dmSetStatus(sizeErr, 'dm-err'); return; }

    if (typeof DecompressionStream === 'undefined') { dmSetStatus(() => L('This browser is too old to read .xlsx offline (needs Chrome/Edge 80+, Firefox 113+, Safari 16.4+).', 'Trình duyệt quá cũ để đọc .xlsx offline (cần Chrome/Edge 80+, Firefox 113+, Safari 16.4+).'), 'dm-err'); return; }

    dmSetStatus(() => L('Reading...', 'Đang đọc...'), '');
    try {
        // Kiểm tra chữ ký file:
        const hdrErr = await verifyXlsxHeader(dbF) || await verifyXlsxHeader(ruF);
        if (hdrErr) { dmSetStatus(hdrErr, 'dm-err'); return; }

        const db = await BRX.readWorkbook(await dbF.arrayBuffer());
        const ru = await BRX.readWorkbook(await ruF.arrayBuffer());
        const res = await BRX.buildUnits(db, ru);
        const meta = nextUpdateMeta(dbF.name);
        pendingUpdate = { key: meta.key, label: meta.label, fileName: dbF.name, units: res.units };
        renderPreview(res);
        dmSetStatus('', '');
        byId('dmApplyBox').style.display = '';
    } catch (e) {
        if (isFileUnreadableError(e)) {
            dmSetStatus(() => '⚠️ ' + L(
                'The selected file was modified or moved on your device. Please re-select the file before reading again.',
                'File đã bị chỉnh sửa hoặc di chuyển. Vui lòng chọn lại file mới nhất rồi thử lại.'
            ), 'dm-err');
        } else {
            dmSetStatus(() => '❌ ' + bmErr(e), 'dm-err');
        }
    }
}

// ----------------------------------------------------------------------
// Áp dụng và khởi tạo
// ----------------------------------------------------------------------

// Áp dụng bộ dữ liệu vừa đọc theo lựa chọn dmMode: "remember" = ghi nhớ trong trình duyệt, "export" = xuất file HTML mới, "both" = cả hai. Thêm vào BR_DATASETS, chuyển sang dùng rồi dọn khung xem trước.
async function dmApply() {
    if (!pendingUpdate) return;
    const mode = (document.querySelector('input[name="dmMode"]:checked') || {}).value || 'both';
    const meta = nextUpdateMeta(pendingUpdate.fileName);
    const ds = { key: meta.key, label: meta.label, units: pendingUpdate.units, inSource: false, persist: false };
    const msgs = [];
    BR_DATASETS.push(ds);
    if (mode === 'remember' || mode === 'both') {
        try {
            ds.persist = true;
            persistDatasets();
            msgs.push(L('Remembered in this browser.', 'Đã ghi nhớ trong trình duyệt.'));
        } catch (e) {
            ds.persist = false;
            msgs.push(L('Could not remember (browser blocked storage).', 'Không ghi nhớ được (trình duyệt chặn lưu trữ).'));
        }
    }
    activateDataset(ds.key, true);
    if (mode === 'export' || mode === 'both') {
        try {
            downloadText('battle_realms_lookup_tool_' + ds.key + '.html', await buildExportHtml());
            msgs.push(L('New HTML file exported.', 'Đã xuất file HTML mới.'));
        } catch (e) {
            msgs.push(L('Export failed: ', 'Xuất file thất bại: ') + (e && e.message ? e.message : e));
        }
    }
    pendingUpdate = null; dmLastRes = null;
    byId('dmApplyBox').style.display = 'none';
    byId('dmPreview').innerHTML = '';
    renderDataModalTexts();
    dmSetStatus(() => '✅ ' + ds.key + ' — ' + msgs.join(' '), 'dm-ok');
}

// Gắn sự kiện cho hộp thoại Dữ liệu.
function initDataModal() {
    byId('dmClose').addEventListener('click', closeDataModal);
    byId('dataModal').addEventListener('click', e => { if (e.target === byId('dataModal')) closeDataModal(); });
    byId('dmReadBtn').addEventListener('click', dmReadFiles);
    byId('dmApplyBtn').addEventListener('click', dmApply);
    byId('dmDelBtn').addEventListener('click', dmDeleteSelected);
    byId('dmActiveSelect').addEventListener('change', () => { activateDataset(byId('dmActiveSelect').value, true); });
    renderDataModalTexts();
}
