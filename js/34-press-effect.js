// ======================================================================
// MODULE: press-effect — Hiệu ứng nhấn nút
// Tạo hiệu ứng thu nhẹ nút bấm tức thì khi chạm/nhấn và tự nhả sau 90ms.
// ======================================================================
// Hiệu ứng nhấn nút: thêm class is-pressed ngay khi nhấn cho các nút trong SEL và tự gỡ khi nhả / hủy / mất focus.
function initPressEffect() {
    // SEL: các nút được áp hiệu ứng. Lún ngay lúc nhấn (0ms), tự nhả sau 90ms.
    const SEL = '.tab-btn, .tab-menu-btn, .sticky-tab-pill, .lang-btn, .sticky-reset-btn, .sort-toggle-btn, .dd-btn, .dd-chip, .dd-sort-rev, .msel-btn, .tier-tab-btn, .back-to-top-btn';
    let pressedEl = null;
    let pressTimer = null;

    const clearPress = (immediate = false) => {
        clearTimeout(pressTimer);
        if (!pressedEl) return;
        const el = pressedEl;
        if (immediate) {
            pressedEl = null;
            if (el.isConnected) el.classList.remove('is-pressed');
        } else {
            pressTimer = setTimeout(() => {
                if (pressedEl === el) pressedEl = null;
                if (el.isConnected) el.classList.remove('is-pressed');
            }, 90);
        }
    };

    document.addEventListener('pointerdown', (e) => {
        clearPress(true);
        const btn = e.target && e.target.closest ? e.target.closest(SEL) : null;
        if (btn && !btn.disabled) {
            pressedEl = btn;
            btn.classList.add('is-pressed');
        }
    }, { capture: true, passive: true });

    ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'touchcancel', 'click', 'blur'].forEach(ev => {
        window.addEventListener(ev, () => clearPress(false), { capture: true, passive: true });
    });
}
