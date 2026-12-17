// ======================================================================
// MODULE: swipe — Vuốt mở/đóng thanh sticky
// Cử chỉ vuốt cảm ứng, bảo vệ khi trang đang trôi.
// Phụ thuộc: sticky-bar, scroll-nav
// ======================================================================

// ----------------------------------------------------------------------
// Cử chỉ vuốt mở/đóng thanh sticky
// ----------------------------------------------------------------------

// Vuốt để mở/đóng thanh sticky: quãng tối thiểu (px) để tính là cú vuốt có hiệu lực. Hướng theo vị trí thanh: thanh ở trên vuốt XUỐNG = mở; chế độ màn hình nhỏ (thanh ở đáy) ngược lại.
const SWIPE_MIN_PX = 40;

// Trạng thái cú vuốt đang theo dõi (null nếu không).
let swipeTrack = null;

// Mốc thời gian (ms) trước đó nuốt click sinh ra sau cú vuốt.
let swipeClickBlockUntil = 0;

// ----------------------------------------------------------------------
// Bảo vệ khi trang đang trôi (fling)
// ----------------------------------------------------------------------

// Bảo vệ khi trang còn đang trôi (fling) ở Chrome Android: cú cuộn cũ được nối tiếp khi chạm vào thanh sticky.
// Thời gian yên lặng (ms) để coi như trang đã dừng hẳn.
const SETTLE_IDLE_MS = 220, SETTLE_MAX_MS = 4000;

// Thời điểm của sự kiện cuộn trang gần nhất.
let lastPageScrollTs = 0;

// Thông tin đang khóa cuộn trang (null nếu không khóa).
let pageFrozen = null;

// Thời điểm bắt đầu giai đoạn chờ trang ngừng trôi.
let settleGuardStart = 0, settleTimer = null;

// Giai đoạn chờ trang ngừng trôi đang diễn ra? (chưa hết SETTLE_IDLE_MS yên lặng)
function collapseGuardActive() { return swipeTrack !== null || (settleGuardStart > 0 && performance.now() - settleGuardStart < SETTLE_MAX_MS); }

// Hoãn việc tự thu gọn thanh sticky cho tới khi trang ngừng cuộn (đặt lại bộ đếm yên lặng).
function holdCollapseUntilScrollSettles() {
    settleGuardStart = performance.now();
    clearTimeout(settleTimer);
    settleTimer = setTimeout(endSettleGuard, SETTLE_IDLE_MS);
}

// Kết thúc giai đoạn chờ trang ngừng trôi.
function endSettleGuard() { settleGuardStart = 0; clearTimeout(settleTimer); lastScrollY = window.scrollY; }

// Khóa cuộn trang tạm thời (overflow-y: hidden) trong lúc kéo thanh sticky; có lưới an toàn tự mở sau 6 giây.
function freezePage() {
    if (pageFrozen) return;
    const de = document.documentElement;
    pageFrozen = { ov: de.style.overflowY, timer: setTimeout(unfreezePage, 6000) }; // lưới an toàn nếu mất touchend
    de.style.overflowY = 'hidden';
}

// Mở khóa cuộn trang đã khóa bởi freezePage.
function unfreezePage() {
    if (!pageFrozen) return;
    const f = pageFrozen; pageFrozen = null;
    clearTimeout(f.timer);
    document.documentElement.style.overflowY = f.ov;
}

// ----------------------------------------------------------------------
// Theo dõi và áp dụng cú vuốt
// ----------------------------------------------------------------------

// Dấu của dy (ngón đi xuống > 0) ứng với hướng MỞ thanh sticky.
function swipeOpenSign() { return settingsCompact ? -1 : 1; }

// Xóa các style inline tạm do cú vuốt đặt lên thân thanh sticky.
function swipeClearBodyStyle() {
    const b = byId('stickyBarBody');
    if (!b) return;
    ['margin-top', 'margin-bottom', 'padding-top', 'padding-bottom', 'max-height', 'opacity', 'visibility', 'pointer-events', 'transition'].forEach(k => b.style.removeProperty(k));
}

// Kết thúc cú vuốt ngay lập tức (thả tay, hủy, hoặc có cú chạm mới): đồng bộ class theo trạng thái thật rồi bỏ style inline.
function swipeFinishNow() {
    updateStickyBarUI();
    swipeClearBodyStyle();
    stickyBarEl.classList.remove('is-dragging');
}

// Đặt tiến độ p (0..1) của cú vuốt: nội suy chiều cao, padding, độ mờ của thân thanh sticky.
function swipeSetValues(s, p) {
    p = Math.max(0, Math.min(1, p));
    s.p = p;
    // Khi tick Disable effects: không tính lại chiều cao/padding từng pixel để đạt tốc độ tối đa
    if (settingsNoSmooth) return;
    const b = s.body;
    b.style.visibility = 'visible';
    b.style.pointerEvents = 'none';
    b.style.opacity = String(p);
    b.style.maxHeight = (s.contentH * p) + 'px';
    Object.keys(s.m).forEach(k => { b.style[k] = (s.m[k] * p) + 'px'; });
}

// Áp tiến độ p lên thân thanh sticky ngay lập tức (không transition).
function swipeApply(s, p) {
    if (!settingsNoSmooth) s.body.style.transition = 'none';
    swipeSetValues(s, p);
}

// Bắt đầu kéo thanh sticky theo ngón tay (mode = open/close, toward = hướng).
function swipeStartDrag(s, mode, toward) {
    if (s.target && typeof s.target.blur === 'function') s.target.blur();
    const b = byId('stickyBarBody');
    s.mode = mode; s.body = b; s.base = toward;
    stickyBarEl.classList.add('is-dragging');
    if (settingsNoSmooth) {
        s.openH = 80;
        swipeApply(s, mode === 'open' ? 0 : 1);
        return;
    }
    if (mode === 'open') b.classList.remove('collapsed');
    b.style.transition = 'none';
    const cs = getComputedStyle(b), f = k => parseFloat(cs[k]) || 0;
    s.m = { marginTop: f('marginTop'), marginBottom: f('marginBottom'), paddingTop: f('paddingTop'), paddingBottom: f('paddingBottom') };
    const maxH = parseFloat(cs.maxHeight);
    const natural = b.scrollHeight - s.m.paddingTop - s.m.paddingBottom;
    s.contentH = Math.max(0, isFinite(maxH) ? Math.min(natural, maxH) : natural);
    s.openH = Math.max(40, s.m.marginTop + s.m.marginBottom + s.m.paddingTop + s.m.paddingBottom + f('borderTopWidth') + f('borderBottomWidth') + s.contentH);
    if (mode === 'open') stickyBarEl.classList.remove('is-collapsed');
    swipeApply(s, mode === 'open' ? 0 : 1);
}

// Thả tay: nếu quãng vuốt đủ lớn thì chốt đổi trạng thái đóng/mở, ngược lại hoàn lại.
function swipeRelease(cancelled) {
    const s = swipeTrack; swipeTrack = null;
    if (!s || !s.mode) return;
    const open = s.mode === 'open';
    const moved = open ? s.last : -s.last;
    const commit = !cancelled && moved >= SWIPE_MIN_PX;
    swipeClickBlockUntil = Date.now() + 400;
    if (settingsCompact && performance.now() - lastPageScrollTs < 300) holdCollapseUntilScrollSettles();
    if (commit) {
        if (open) {
            ignoreScrollCollapseUntil = Math.max(ignoreScrollCollapseUntil, Date.now() + 650);
            lastScrollY = window.scrollY;
            setStickyCollapsed(false);
        } else {
            setStickyCollapsed(true);
        }
    }
    // Chốt trạng thái ngay lập tức ở cả 2 chế độ (không chạy hiệu ứng trượt nốt sau khi thả tay)
    swipeFinishNow();
}

// Điểm chạm có nằm trong thanh sticky (hoặc vùng đệm mở rộng khi thanh đóng ở chế độ màn hình nhỏ) không.
function isTouchOnStickyBar(e) {
    const touch = e.touches[0] || e.changedTouches[0];
    if (!touch) return false;
    const t = e.target;
    // Nếu chạm trực tiếp vào phần tử thuộc thanh sticky -> chắc chắn đúng
    if (t && t.closest && t.closest('#stickyFilterBar')) return true;

    // Ở chế độ màn hình nhỏ khi thanh sticky đang đóng: kiểm tra theo tọa độ khung nhìn thực tế (bù trừ lệch thanh địa chỉ Chrome)
    if (settingsCompact && isStickyCollapsed) {
        const rect = stickyBarEl.getBoundingClientRect();
        const isScrolling = (performance.now() - lastPageScrollTs) < 800;
        // Mở rộng vùng nhận diện lên trên (bù chiều cao thanh địa chỉ Chrome + vùng đệm ngón tay) và xuống sát đáy màn hình
        const padTop = isScrolling ? 30 : 4;
        const padBottom = 30;
        return (
            touch.clientX >= rect.left &&
            touch.clientX <= rect.right &&
            touch.clientY >= (rect.top - padTop) &&
            touch.clientY <= (rect.bottom + padBottom)
        );
    }
    return false;
}

// ----------------------------------------------------------------------
// Gắn sự kiện
// ----------------------------------------------------------------------

// Gắn sự kiện cảm ứng để mở/đóng thanh sticky bằng cú vuốt (touchstart/move/end/cancel ở pha capture), bộ bảo vệ khi trang còn đang trôi và việc nuốt click sinh ra sau cú vuốt.
// Được gọi một lần từ startApp() theo thứ tự cố định.
function bindSwipeEvents() {
    window.addEventListener('scroll', () => {
        lastPageScrollTs = performance.now();
        if (settleGuardStart) { clearTimeout(settleTimer); settleTimer = setTimeout(endSettleGuard, SETTLE_IDLE_MS); } // còn cuộn: gia hạn
    }, { passive: true });
    // Bắt đầu theo dõi: chỉ khi 1 ngón chạm vào thanh sticky (không phải menu hay thân thanh đang cuộn được); ghi nhận trang đang trôi (fling) và có cho phép chạm-để-mở hay không.
    window.addEventListener('touchstart', (e) => {
        swipeTrack = null;
        if (e.touches.length !== 1) return;
        if (!isTouchOnStickyBar(e)) return;

        const t = e.target;
        if (t && t.closest && t.closest('#stickySettingsMenu, .tab-menu-dropdown')) return;
        const body = t && t.closest ? t.closest('.sticky-bar-body') : null;
        if (body && body.scrollHeight > body.clientHeight + 1 && body.scrollTop > 0) return;

        const isFlinging = (performance.now() - lastPageScrollTs) < 250;
        const hitInsideBar = !!(t && t.closest && t.closest('#stickyFilterBar'));
        const interactive = !!(t && t.closest && t.closest('button, a, label, summary, input, select, textarea'));

        swipeTrack = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            target: t,
            mode: null,
            p: 0,
            last: 0,
            fling: isFlinging,
            // Chỉ cho phép chạm-để-mở (tap) nếu ngón tay chạm trực tiếp vào bên trong thanh sticky, tránh mở nhầm khi chạm nội dung sát mép trên
            tapOk: hitInsideBar && (!interactive || !!(t.closest('#stickyGearBtn') && antiMisActive()))
        };

        if (settingsCompact && isFlinging) {
            if (e.cancelable && !interactive) e.preventDefault();
            freezePage();
            holdCollapseUntilScrollSettles();
        }
    }, { capture: true, passive: false });
    // Theo ngón tay: đủ quãng và đủ dọc thì chốt hướng mở/đóng; vuốt sai hướng thì nhả để trang cuộn bình thường.
    window.addEventListener('touchmove', (e) => {
        const s = swipeTrack;
        if (!s) return;
        if (e.touches.length !== 1) { if (s.mode) swipeRelease(true); else swipeTrack = null; return; }
        const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
        const toward = dy * swipeOpenSign();
        if (!s.mode) {
            if (Math.abs(dy) < 8 || Math.abs(dy) < Math.abs(dx) * 1.5) return;
            if (!isStickyCollapsed && toward > 0) { if (e.cancelable) e.preventDefault(); return; }
            const wantOpen = isStickyCollapsed && toward > 0;
            const wantClose = !isStickyCollapsed && toward < 0 && !stickyHoldOpen;
            if (!wantOpen && !wantClose) {
                // Vuốt sai hướng (ví dụ thanh sticky đang đóng mà vuốt xuống để cuộn trang): nhả theo dõi để trang cuộn bình thường
                swipeTrack = null;
                unfreezePage();
                return;
            }
            swipeStartDrag(s, wantOpen ? 'open' : 'close', toward);
        }
        if (e.cancelable) e.preventDefault();
        s.last = toward;
        const delta = toward - s.base;
        swipeApply(s, s.mode === 'open' ? delta / s.openH : 1 + delta / s.openH);

        // Khi tick Disable effects: vượt ngưỡng 40px (SWIPE_MIN_PX) là đóng/mở ngay lập tức, không cần đợi nhấc tay
        if (settingsNoSmooth && (s.mode === 'open' ? s.last : -s.last) >= SWIPE_MIN_PX) {
            swipeRelease(false);
            unfreezePage();
        }
    }, { capture: true, passive: false });
    // Nhả tay: chốt hoặc hoàn lại; nếu là cú chạm nhẹ lúc trang đang trôi và thanh sticky đang đóng thì mở thanh.
    window.addEventListener('touchend', (e) => {
        const s = swipeTrack;
        if (!s) return;
        const ct = e.changedTouches && e.changedTouches[0];
        swipeRelease(false);
        unfreezePage();
        if (s.fling && s.tapOk && !s.mode && ct && isStickyCollapsed && Math.hypot(ct.clientX - s.x, ct.clientY - s.y) < 12) {
            swipeClickBlockUntil = Date.now() + 400;
            ignoreScrollCollapseUntil = Date.now() + 650;
            lastScrollY = window.scrollY;
            setStickyCollapsed(false);
        }
    }, { capture: true, passive: true });
    // Hệ thống hủy cú chạm: hoàn lại trạng thái.
    window.addEventListener('touchcancel', () => {
        if (!swipeTrack) return;
        swipeRelease(true);
        unfreezePage();
    }, { capture: true, passive: true });
    // Phòng khi trình duyệt vẫn sinh click sau cú vuốt: nuốt click trong 400ms để không kích hoạt nút/mở thanh sticky ngoài ý muốn.
    stickyBarEl.addEventListener('click', (e) => {
        if (Date.now() < swipeClickBlockUntil) { e.stopPropagation(); e.preventDefault(); }
    }, true);
}
