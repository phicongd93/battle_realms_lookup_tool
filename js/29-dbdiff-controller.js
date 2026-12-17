// ======================================================================
// MODULE: dbdiff-controller — Tab 4 — Điều khiển
// Chạy so sánh, xử lý sự kiện bộ lọc và khởi tạo tab.
// Phụ thuộc: dbdiff-view, dbdiff-history
// ======================================================================

// Chạy so sánh database: kiểm tra file (dung lượng, chữ ký, trình duyệt hỗ trợ), đọc 2 database + file quy tắc tùy chọn, so sánh từng sheet kèm tiến độ, vẽ kết quả rồi lưu vào lịch sử. Có xử lý riêng cho file bị sửa/di chuyển.
async function ddRun() {
    if (ddState.running) return;
    const oF = byId('ddOldFile').files[0], nF = byId('ddNewFile').files[0], rF = byId('ddRulesFile').files[0];
    if (!oF || !nF) { ddStatus(() => L('Please choose both the old and the new database files.', 'Hãy chọn đủ file database cũ và mới.'), 'dm-err'); return; }

    // Kiểm tra dung lượng file:
    const sizeErr = checkXlsxFile(oF) || checkXlsxFile(nF) || checkXlsxFile(rF);
    if (sizeErr) { ddStatus(sizeErr, 'dm-err'); return; }

    if (typeof DecompressionStream === 'undefined') { ddStatus(() => L('This browser is too old to read .xlsx offline (needs Chrome/Edge 80+, Firefox 113+, Safari 16.4+).', 'Trình duyệt quá cũ để đọc .xlsx offline (cần Chrome/Edge 80+, Firefox 113+, Safari 16.4+).'), 'dm-err'); return; }

    ddState.running = true;
    renderDbDiffTexts();
    byId('ddRunBtn').disabled = true;
    ddStatus(() => L('Reading files...', 'Đang đọc file...'), '');
    const t0 = performance.now();
    try {
        // Kiểm tra chữ ký file (nằm trong try để bắt được lỗi nếu file bị sửa bên ngoài):
        const hdrErr = await verifyXlsxHeader(oF) || await verifyXlsxHeader(nF) || await verifyXlsxHeader(rF);
        if (hdrErr) { ddStatus(hdrErr, 'dm-err'); return; }

        // Xả RAM trước khi nạp mới
        ddState.result = null;
        ddState.filtered = [];
        
        const oldWb = await BRX.readWorkbook(await oF.arrayBuffer());
        const newWb = await BRX.readWorkbook(await nF.arrayBuffer());
        let rules = null;
        if (rF) rules = await BRX.readDiffRules(await BRX.readWorkbook(await rF.arrayBuffer()));
        const res = await BRX.diffDatabases(oldWb, newWb, rules || undefined, (i, n, name) => {
            ddStatus(() => L('Comparing sheet ', 'Đang so sánh sheet ') + (i + 1) + '/' + n + ': ' + name, '');
        });
        res.rulesUsed = !!(rules && (rules.enumMap.length || rules.labels.length || Object.keys(rules.sheetInfo).length));
        res.fileNames = { old: oF.name, new: nF.name };
        if (oF.name === nF.name && oF.size === nF.size && oF.lastModified === nF.lastModified) res.notes.unshift({ kind: 'same' });
        ddState.result = res;
        ddState.page = 1;
        ddRebuildSheetSelect();
        renderDbDiff();
        let hn = { ok: false, lost: 0 };
        try { hn = await ddHistSave(res); } catch (e) { ddState.histId = null; }
        ddHistRefreshUI(ddState.histId);
        const histMsg = () => hn.ok ? (L(' Saved to history.', ' Đã lưu vào lịch sử.') + (hn.lost ? L(' (' + hn.lost + ' oldest removed)', ' (đã bỏ ' + hn.lost + ' lần cũ nhất)') : ''))
            : L(' Could not save to history (browser storage full or blocked).', ' Không lưu được vào lịch sử (bộ nhớ trình duyệt đầy hoặc bị chặn).');
        const secs = ((performance.now() - t0) / 1000).toFixed(1);
        ddStatus(() => '✅ ' + L('Done: ', 'Xong: ') + res.records.length + L(' differences in ', ' khác biệt trong ') + secs + 's.' + histMsg(), 'dm-ok');
    } catch (e) {
        if (isFileUnreadableError(e)) {
            ddStatus(() => '⚠️ ' + L(
                'One of the selected files was modified or moved. Please re-select them and click Compare again.',
                'Một trong các file đã bị chỉnh sửa hoặc di chuyển sau khi chọn. Vui lòng chọn lại file mới nhất rồi bấm So sánh.'
            ), 'dm-err');
        } else {
            ddStatus(() => '❌ ' + bmErr(e), 'dm-err');
        }
    } finally {
        ddState.running = false;
        byId('ddRunBtn').disabled = false;
        renderDbDiffTexts();
    }
}

// Khi bộ lọc đổi: về trang 1, lưu bộ lọc vào lịch sử, vẽ lại và cuộn tới đầu danh sách.
function ddOnFilter() {
    ddState.page = 1;
    ddHistQueueSaveFilters();
    renderDbDiff();
    requestAnimationFrame(alignToResultsTop); // mốc dừng = đầu danh sách khác biệt (xem resultsAnchorEl)
}

// Đặt mọi bộ lọc của tab 4 về mặc định.
function resetDbDiffFilters() {
    const setv = (id, v) => { const e = byId(id); if (e) e.value = v; };
    ['ddFGroup', 'ddFValKind', 'ddFDir'].forEach(id => setv(id, 'ALL'));
    ['ddFSheet', 'ddFField', 'ddFType', 'ddFSearchCols'].forEach(id => msSet(id, [], true));
    setv('ddFSort', 'DEFAULT'); setv('ddFKeyword', ''); setv('ddFMinPct', '');
    ddState.sortRev = false; ddSyncSortRev();
    ddOnFilter();
    updateFilterStates();
}

// Khởi tạo tab 4: gắn sự kiện bộ lọc, nút chạy, lịch sử, chip/hàng/phân trang trong kết quả; vẽ lần đầu.
function initDbDiff() {
    ['ddFSheet', 'ddFField', 'ddFType', 'ddFSearchCols', 'ddFGroup', 'ddFValKind', 'ddFDir', 'ddFSort'].forEach(id => byId(id).addEventListener('change', ddOnFilter));
    byId('ddFSort').addEventListener('change', ddSyncSortRev); // tooltip nút đảo đổi theo kiểu sắp xếp
    byId('ddFSortRev').addEventListener('click', () => { ddState.sortRev = !ddState.sortRev; ddSyncSortRev(); ddOnFilter(); });
    ['ddFKeyword', 'ddFMinPct'].forEach(id => byId(id).addEventListener('input', () => {
        clearTimeout(ddState.timer);
        ddState.timer = setTimeout(ddOnFilter, 200);
    }));
    byId('ddRunBtn').addEventListener('click', ddRun);
    byId('ddHistRestore').addEventListener('click', ddHistRestore);
    byId('ddHistDel').addEventListener('click', () => ddHistDelete(false));
    byId('ddHistClear').addEventListener('click', () => ddHistDelete(true));
    const out = byId('dbDiffOutput');
    out.addEventListener('click', e => {
        const t = e.target.closest ? e.target : null;
        if (!t) return;
        const chip = t.closest('[data-dd-type]');
        if (chip) { const ty = chip.getAttribute('data-dd-type'); msSet('ddFType', ty === 'ALL' ? [] : [ty], true); ddOnFilter(); return; }
        const row = t.closest('[data-dd-sheet]');
        if (row) {
            const name = row.getAttribute('data-dd-sheet');
            if (MSEL.ddFSheet && MSEL.ddFSheet.opts.some(o => o[0] === name)) { msSet('ddFSheet', [name], true); ddOnFilter(); }
            return;
        }
        const pg = t.closest('[data-dd-page]');
        if (pg && !pg.disabled) {
            const k = pg.getAttribute('data-dd-page');
            const pages = Math.max(1, Math.ceil(ddState.filtered.length / ddState.pageSize));
            ddState.page = k === 'first' ? 1 : k === 'prev' ? ddState.page - 1 : k === 'next' ? ddState.page + 1 : pages;
            renderDbDiffPageOnly();
            return;
        }
        if (t.closest('#ddExportBtn')) ddExportCsv();
    });
    out.addEventListener('change', e => {
        if (e.target && e.target.id === 'ddPageSize') { ddState.pageSize = parseInt(e.target.value, 10) || 100; ddState.page = 1; renderDbDiffPageOnly(); ddHistQueueSaveFilters(); }
    });
    out.addEventListener('toggle', e => { if (e.target && e.target.id === 'ddSheetsDetails') ddState.sheetsOpen = e.target.open; }, true);
    renderDbDiffTexts();
    renderDbDiff();
}
