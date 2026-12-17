// ======================================================================
// MODULE: scroll-nav — Cuộn trang & Back to top
// Căn đầu kết quả, nút lên đầu trang từng bậc, nhớ vị trí cuộn từng tab.
// Phụ thuộc: ui-state, sticky-bar
// ======================================================================

// ----------------------------------------------------------------------
// Căn cuộn sau khi đổi bộ lọc
// ----------------------------------------------------------------------

// Đổi bộ lọc làm nội dung co/giãn -> trình duyệt tự chỉnh cuộn và phát sự kiện scroll không do người dùng.
// Tạm bỏ qua việc tự thu gọn thanh sticky/đóng dropdown trong ms mili-giây.
function suppressScrollCollapse(ms = 1000) {
    ignoreScrollCollapseUntil = Math.max(ignoreScrollCollapseUntil, Date.now() + ms);
    lastScrollY = window.scrollY;
}
['change', 'input', 'click'].forEach(ev => {
    stickyBarEl.addEventListener(ev, () => { if (!isStickyCollapsed) suppressScrollCollapse(); }, true);
});

// Mép trên vùng nhìn thấy được thanh sticky chừa lại: đáy thanh (thanh ở trên) hoặc 0 (chế độ màn hình nhỏ: thanh ở đáy).
function stickyTopInset() {
    return settingsCompact ? 0 : stickyBarEl.getBoundingClientRect().bottom;
}

// Vị trí cuộn (scrollY) để đầu phần tử nằm ngay dưới thanh sticky (cách 8px).
function scrollYFor(el, barBottom) {
    return Math.max(0, Math.round(window.scrollY + el.getBoundingClientRect().top - barBottom - 8));
}

// Mốc dừng khi cuộn sau đổi bộ lọc: đầu vùng kết quả của tab; riêng tab Database Diff lấy đầu danh sách (bảng) khác biệt.
function resultsAnchorEl() {
    if (activeTabId === 'tabDbDiff') {
        const list = byId('ddListCard');
        if (list) return list;
    }
    return byId(activeTabId);
}

// Sau khi đổi bộ lọc: cuộn để đầu vùng kết quả nằm ngay dưới thanh sticky. Tắt được bằng cài đặt "Tự động cuộn khi đổi bộ lọc".
function alignToResultsTop() {
    if (!settingsAutoScroll) return;
    const area = resultsAnchorEl();
    if (!area) return;
    const barBottom = stickyTopInset();
    const target = scrollYFor(area, barBottom);
    if (Math.abs(target - window.scrollY) < 2) return;
    lockCardScroll(400);
    suppressScrollCollapse();
    window.scrollTo({ top: target, behavior: 'auto' });
    // Sau khi cuộn, thanh sticky có thể đổi chiều cao vài px (cụm tab pill hiện ra khi cụm tab chính khuất): căn lại 1 lần.
    requestAnimationFrame(() => requestAnimationFrame(() => {
        const t2 = scrollYFor(area, stickyTopInset());
        if (Math.abs(t2 - window.scrollY) >= 2) { suppressScrollCollapse(); window.scrollTo({ top: t2, behavior: 'auto' }); }
    }));
}

// ----------------------------------------------------------------------
// Nút Back to top (cuộn từng bậc)
// ----------------------------------------------------------------------

// Nút Back to top cuộn từng bậc. Các bậc (thấp -> cao): tab 1-3 = đầu kết quả, đầu trang; tab 4 = đầu bảng chi tiết, đầu kết quả, đầu trang.
// Biến này là đích cuộn đang chờ (null nếu không).
let bttPendingY = null;

// Danh sách vị trí cuộn của các bậc Back to top cho tab hiện tại.
function backToTopTargets(barBottom) {
    const els = activeTabId === 'tabDbDiff'
        ? [byId('ddListCard'), byId('dbDiffOutput')]
        : [byId(activeTabId)];
    const ys = [];
    els.forEach(el => { if (el) ys.push(scrollYFor(el, barBottom)); });
    return ys.filter((y, i) => y > 8 && ys.indexOf(y) === i).sort((p, q) => q - p);
}

// Xử lý nhấn nút Back to top: cuộn lên bậc kế tiếp (hoặc thẳng lên đầu nếu bật settingsNoStepScroll - "Disable step-by-step scroll up").
function scrollToTop() {
    // Thanh sticky sắp tự thu gọn khi cuộn: thu gọn trước để tính vị trí neo theo đúng chiều cao thanh lúc đến nơi (đang ghim thì giữ nguyên)
    if (!isStickyCollapsed && !stickyHoldOpen) {
        stickyBarEl.style.transition = 'none'; // đo ngay chiều cao thanh đã thu gọn, không chờ hiệu ứng padding
        setStickyCollapsed(true);
        stickyBarEl.getBoundingClientRect();
        stickyBarEl.style.transition = '';
    }
    const base = bttPendingY !== null ? bttPendingY : window.scrollY;
    let target = 0;
    if (!settingsNoStepScroll) {
        const next = backToTopTargets(stickyTopInset()).find(y => y < base - 8);
        if (next !== undefined) target = next;
    }
    bttPendingY = target;
    // Trong lúc cuộn mượt, tạm tắt bù scroll (scrollBy sẽ làm hủy cuộn mượt đang chạy)
    window.cardScrollLock = true;
    const unlock = () => { window.cardScrollLock = false; bttPendingY = null; };
    clearTimeout(window.bttUnlockTimer);
    window.addEventListener('scrollend', unlock, { once: true });
    window.bttUnlockTimer = setTimeout(unlock, 3000);
    window.scrollTo({ top: target, behavior: 'smooth' });
}

// ----------------------------------------------------------------------
// Xử lý cuộn trang
// ----------------------------------------------------------------------

// Cờ chống xử lý cuộn nhiều lần trong một khung hình.
let scrollTicking = false;

// ----------------------------------------------------------------------
// Nhớ vị trí cuộn từng tab
// ----------------------------------------------------------------------

// Vị trí cuộn của từng tab (nhớ khi rời tab, khôi phục khi quay lại bằng cụm tab pill).
const tabScrollMemory = {};

// Khôi phục vị trí cuộn y (áp dụng nhiều lần để bù nội dung co giãn) mà không làm thanh sticky thu gọn.
function restoreScrollPos(y) {
    lockCardScroll(500);
    suppressScrollCollapse(900);
    const apply = () => {
        if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: 'auto' });
        lastScrollY = window.scrollY;
    };
    apply();
    requestAnimationFrame(apply);
    setTimeout(apply, 120);
}

// ----------------------------------------------------------------------
// Gắn sự kiện
// ----------------------------------------------------------------------

// Gắn bộ xử lý cuộn trang (gộp theo khung hình): đóng menu tab, tự thu gọn thanh sticky khi cuộn đủ xa, cập nhật trạng thái cụm tab chính và hiện/làm mờ nút Back to top.
// Được gọi một lần từ startApp() theo thứ tự cố định.
function bindScrollNavEvents() {
    window.addEventListener('scroll', () => {
        if (!scrollTicking) {
            window.requestAnimationFrame(() => {
                // Cuộn đủ 5px: đóng menu tab; tự thu gọn thanh sticky (trừ khi đang trong cửa sổ bỏ qua hoặc trang còn trôi); cập nhật tab chính và nút Back to top.
                const currentScrollY = window.scrollY;
                const deltaY = currentScrollY - lastScrollY;
                if (Math.abs(deltaY) >= 5) closeMenusOnScroll();

                if (
                    !isStickyCollapsed &&
                    Date.now() >= ignoreScrollCollapseUntil &&
                    !(settingsCompact && collapseGuardActive()) &&
                    Math.abs(deltaY) >= 5
                ) {
                    setStickyCollapsed(true);
                }

                checkTabNavVisibility();

                const bttBtn = byId('backToTopBtn');
                if (bttBtn) {
                    bttBtn.classList.toggle('visible', currentScrollY > 250);
                    bttBtn.classList.remove('dimmed');
                    clearTimeout(window.scrollStopTimer);
                    window.scrollStopTimer = setTimeout(() => {
                        if (currentScrollY > 250) {
                            bttBtn.classList.add('dimmed');
                        }
                    }, 50);
                }
                lastScrollY = currentScrollY;
                scrollTicking = false;
            });
            scrollTicking = true;
        }
    }, { passive: true });
}
