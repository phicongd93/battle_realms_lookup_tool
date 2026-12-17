// ======================================================================
// MODULE: boot — Khởi động
// Nạp dữ liệu ban đầu, dựng giao diện, gắn sự kiện toàn cục và chạy ứng dụng.
// Phụ thuộc: tất cả module trên
// ======================================================================
function bootApp() {
    try {
        const saved = localStorage.getItem(LANG_STORAGE_KEY);
        if (saved === 'en' || saved === 'vi') currentLang = saved;
    } catch (e) {}

    // Dữ liệu: đăng ký các bộ dữ liệu rồi chọn bộ ban đầu.
    registerStoredDatasets();
    pickInitialDataset();
    // Dựng các thành phần giao diện.
    initMultiSelects();
    initTabClusters();
    initSettingsMenu();
    updateThemeBtn();
    updateFooterText();
    updateStickyBarUI();
    updateLookupSortBtnLabel();
    populateLookupUnits();
    populateCompareDropdowns();
    renderResults();
    renderWeaknessFilter();
    renderComparison();
    // Hộp thoại Dữ liệu, tab So sánh database và trạng thái các ô lọc.
    initDataModal();
    initDbDiff();
    updateFilterStates();
    
    // Mặc định là English; chỉ áp bản dịch khi ngôn ngữ đã lưu là tiếng Việt.
    if (currentLang === 'vi') {
        setLanguage('vi');
    }
}

// Phím Escape: nếu hộp thoại Dữ liệu đang mở thì chỉ đóng nó; ngược lại đóng mọi menu (tab, cài đặt, dropdown checkbox) qua closeAllTabMenus().
function bindEscapeKey() {
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const modal = byId('dataModal');
        if (modal && modal.style.display !== 'none') {
            closeDataModal();
            return;
        }
        closeAllTabMenus();
    });
}

// Điểm vào của ứng dụng: chụp mã nguồn gốc (cho chức năng xuất HTML), gắn sự kiện toàn cục theo thứ tự cố định rồi chạy bootApp().
function startApp() {
    try {
        let raw = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;
        raw = raw.replace(/<!-- Code injected by live-server -->[\s\S]*?<\/script>\s*/gi, '');
        window.BR_PRISTINE_HTML = raw;
    } catch (e) {
        window.BR_PRISTINE_HTML = '';
    }
    bindStickyBarEvents();
    bindSwipeEvents();
    bindScrollNavEvents();
    bindTooltipsEvents();
    bindFilterWiringEvents();
    initDebugTouch();
    initPressEffect();
    bindEscapeKey();
    bootApp();
}
startApp();
