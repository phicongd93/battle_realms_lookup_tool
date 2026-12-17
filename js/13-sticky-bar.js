// ======================================================================
// MODULE: sticky-bar — Thanh sticky
// Đóng/mở, độ cao, hiện/ẩn cụm tab, nhấp ra ngoài để thu gọn.
// Phụ thuộc: i18n, utils, ui-state, multiselect
// ======================================================================

// ----------------------------------------------------------------------
// Đóng/mở thanh sticky và giao diện
// ----------------------------------------------------------------------

// Cập nhật giao diện thanh sticky theo trạng thái: gợi ý, class ghim/đóng/ẩn pill, chế độ vuốt (touch-action).
function updateStickyBarUI() {
    const bar = byId('stickyFilterBar');
    const body = byId('stickyBarBody');
    const hint = byId('stickyHintText');
    const t = TRANSLATIONS[currentLang];

    const hintText = isStickyCollapsed ? t.hintCollapsed : (stickyHoldOpen ? t.hintPinned : t.hintExpanded);
    if (hint && hint.textContent !== hintText) hint.textContent = hintText;

    bar.classList.toggle('hide-sticky-pills', isMainTabNavVisible);
    // Thanh sticky đóng / đang ghim = chỉ cú vuốt hướng MỞ được dùng; cho trang cuộn theo hướng còn lại. Thanh sticky mở (không ghim) dùng cả 2 hướng.
    bar.classList.toggle('swipe-passthru', isStickyCollapsed || stickyHoldOpen);
    const pinBtn = byId('stickyPinBtn');
    if (pinBtn) {
        pinBtn.classList.toggle('active', stickyHoldOpen);
        pinBtn.setAttribute('aria-pressed', String(stickyHoldOpen));
        const pinTip = stickyHoldOpen ? t.unpinTip : t.pinTip;
        pinBtn.title = pinTip;
        pinBtn.setAttribute('aria-label', pinTip);
    }

    const pillsHidden = bar.classList.contains('hide-sticky-pills');
    if (pillsHidden !== lastPillsHidden) {
        lastPillsHidden = pillsHidden;
        if (!pillsHidden) tabClusters.forEach(c => { if (c.kind === 'pill') layoutTabCluster(c); });
    }

    if (isStickyCollapsed) {
        body.classList.add('collapsed');
        bar.classList.add('is-collapsed');
        // Thanh sticky đóng: đóng menu cài đặt nếu đang bật Chống chạm nhầm (khi tắt Chống chạm nhầm thì cho phép mở menu lúc thanh sticky đóng).
        if (antiMisActive()) closeSettingsMenu();
    } else {
        body.classList.remove('collapsed');
        bar.classList.remove('is-collapsed');
    }
    // Chống chạm nhầm: thanh sticky đang mở (không ghim) -> lớp tối chặn chạm ở vùng bên ngoài.
    document.body.classList.toggle('anti-mis-lock', antiMisActive() && !isStickyCollapsed && !stickyHoldOpen);
}

// Bộ hẹn giờ tắt hiệu ứng nháy của thanh nắm (grabber).
let grabberFlashTimer = null;

// Thanh nắm nháy màu nhấn mỗi khi thanh sticky đổi trạng thái đóng/mở (mọi nguyên nhân). Gọi lại giữa chừng thì nháy lại từ đầu.
function flashGrabber() {
    const bar = byId('stickyFilterBar');
    if (!bar) return;
    clearTimeout(grabberFlashTimer);
    bar.classList.remove('grabber-flash');
    void bar.offsetWidth; // ép tính lại style để animation chạy lại từ đầu
    bar.classList.add('grabber-flash');
    grabberFlashTimer = setTimeout(() => bar.classList.remove('grabber-flash'), 900);
}

// Đóng/mở thanh sticky (từ chối thu gọn khi đang ghim) và đóng các menu liên quan.
function setStickyCollapsed(collapsed) {
    if (isStickyCollapsed === collapsed) return;
    if (collapsed && stickyHoldOpen) return; // đang ghim: không tự thu gọn
    isStickyCollapsed = collapsed;
    flashGrabber();
    if (collapsed) msClose();
    if (collapsed) closeSettingsMenu(); // đang mở -> đóng: menu cài đặt đóng theo
    updateStickyBarUI();
}

// ----------------------------------------------------------------------
// Theo dõi cụm tab chính và kích thước thanh sticky
// ----------------------------------------------------------------------

// Phần tử cụm tab chính trên trang (để theo dõi có còn nhìn thấy không).
const mainTabNavEl = byId('mainTabNav');

// Phần tử thanh sticky.
const stickyBarEl = byId('stickyFilterBar');

// Kiểm tra cụm tab chính có còn nhìn thấy không để quyết định ẩn/hiện cụm tab pill trên thanh sticky.
function checkTabNavVisibility() {
    if (!mainTabNavEl || !stickyBarEl) return;
    const navRect = mainTabNavEl.getBoundingClientRect();
    const barBottom = stickyBarEl.getBoundingClientRect().bottom;

    // Cụm tab chính bị khuất quá 1/2 chiều cao => coi như không còn nhìn thấy:
    // - Chế độ màn hình nhỏ (thanh sticky ở đáy): cuộn lên quá 1/2 chiều cao khỏi mép trên màn hình.
    // - Chế độ thường (thanh sticky ở trên): bị đáy thanh sticky che phủ quá 1/2 chiều cao.
    const nowVisible = settingsCompact
        ? navRect.bottom > navRect.height * 0.5
        : !(navRect.top <= barBottom && (barBottom - navRect.top) >= navRect.height * 0.5);

    if (nowVisible !== isMainTabNavVisible) {
        isMainTabNavVisible = nowVisible;
        closeMenusOnScroll();
        updateStickyBarUI();
    }
}

// Cờ: đã đặt lịch xử lý resize ở khung hình kế.
let resizeRafQueued = false;

// Chiều cao thật gần nhất của thanh sticky (px) để chỉ cập nhật biến CSS khi đổi.
let lastBarH = -1;

// Chỉ ở chế độ màn hình nhỏ: đo chiều cao thật của thanh sticky (border-box) và ghi vào biến CSS --bar-h để nút Back to top luôn cách thanh 12px (xem CSS); ngoài chế độ này chỉ gỡ class body-scrolls.
function syncBarHeightVar() {
    if (!settingsCompact) { lastBarH = -1; stickyBarEl.classList.remove('body-scrolls'); return; }
    const btn = byId('backToTopBtn');
    if (!btn) return;
    const h = Math.round(stickyBarEl.getBoundingClientRect().height);
    if (h !== lastBarH) { lastBarH = h; btn.style.setProperty('--bar-h', h + 'px'); }
    syncBodyScrollClass();
}

// Bật class body-scrolls khi thân bộ lọc tự cuộn được (chế độ màn hình nhỏ, thanh sticky mở rất cao) để nhận cử chỉ cuộn dọc.
function syncBodyScrollClass() {
    const body = byId('stickyBarBody');
    stickyBarEl.classList.toggle('body-scrolls', !!body && settingsCompact && !isStickyCollapsed && body.scrollHeight > body.clientHeight + 1);
}

// ----------------------------------------------------------------------
// Gắn sự kiện
// ----------------------------------------------------------------------

// Gắn sự kiện của thanh sticky: dàn lại khi đổi kích thước cửa sổ (gộp theo khung hình), theo dõi chiều cao thanh, căn cuộn về đầu kết quả khi đổi bộ lọc, cập nhật badge khi lọc, mở thanh khi chạm vào lúc đang thu gọn, và thu gọn/đóng menu khi nhấp ra ngoài.
// Được gọi một lần từ startApp() theo thứ tự cố định.
function bindStickyBarEvents() {
    // Đổi kích thước cửa sổ (gộp theo khung hình): đo lại cụm tab chính, chiều cao thanh sticky, vị trí panel, bố cục cụm tab; xóa chiều cao ước lượng của thẻ ảo hóa khi chiều rộng đổi.
    window.addEventListener('resize', () => {
        if (resizeRafQueued) return;
        resizeRafQueued = true;
        requestAnimationFrame(() => {
            resizeRafQueued = false;
            checkTabNavVisibility();
            syncBarHeightVar();
            if (msOpenId) msPosition();
            tabClusters.forEach(layoutTabCluster);
            if (window.innerWidth !== cardLastWidth) {
                cardLastWidth = window.innerWidth;
                document.querySelectorAll('.target-card.cv-off').forEach(c => { c.style.containIntrinsicHeight = ''; });
            }
        });
    }, { passive: true });
    checkTabNavVisibility();
    if ('ResizeObserver' in window) new ResizeObserver(syncBarHeightVar).observe(stickyBarEl, { box: 'border-box' });
    stickyBarEl.addEventListener('transitionend', syncBarHeightVar);
    syncBarHeightVar();
    // Đổi ô lọc hoặc bấm nút sắp xếp/Reset: căn cuộn về đầu kết quả (nếu bật tự cuộn).
    stickyBarEl.addEventListener('change', (e) => {
        if (e.target && e.target.matches && e.target.matches('select, .msel')) requestAnimationFrame(alignToResultsTop);
    }, true);
    stickyBarEl.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.sort-toggle-btn, .sticky-reset-btn')) requestAnimationFrame(alignToResultsTop);
    }, true);

    // Cập nhật badge đếm điều kiện và nút xóa ô nhập mỗi khi có thay đổi trong thanh sticky.
    ['change', 'input'].forEach(ev => {
        stickyBarEl.addEventListener(ev, () => { updateFilterStates(); });
    });
    // Mở ra khi nhấp trực tiếp vào thanh sticky khi đang thu gọn.
    byId('stickyFilterBar').addEventListener('click', (e) => {
        if (isStickyCollapsed) {
            // Thanh sticky đóng: thao tác trong menu cài đặt, và bánh răng (khi được phép mở menu lúc thanh đóng) không làm thanh mở ra.
            if (e.target.closest('#stickySettingsMenu')) return;
            if (e.target.closest('#stickyGearBtn') && !antiMisActive()) return;
            e.stopPropagation();
            ignoreScrollCollapseUntil = Date.now() + 650;
            lastScrollY = window.scrollY;
            setStickyCollapsed(false);
        }
    });
    // Đóng các menu/dropdown và thu gọn thanh sticky khi người dùng nhấp ra vùng bên ngoài.
    document.addEventListener('click', (e) => {
        const t = e.target;
        if (!t || !document.body.contains(t) || !t.closest) return;

        // 1. Đóng menu tab, menu cài đặt và dropdown checkbox nếu nhấp ra ngoài các vùng điều khiển của chúng.
        if (!t.closest('.tab-menu-wrap') && !t.closest('.msel') && !t.closest('.msel-panel') && !t.closest('.sticky-title-group')) {
            closeAllTabMenus();
        }

        // 2. Tự thu gọn thanh sticky nếu đang mở và nhấp ra ngoài phạm vi thanh (ở chế độ Chống chạm nhầm, #antiMisOverlay xử lý trước).
        if (!isStickyCollapsed && !t.closest('.tab-btn') && !t.closest('.msel-panel') && !t.closest('#stickyFilterWrapper')) {
            setStickyCollapsed(true);
        }
    });
}
