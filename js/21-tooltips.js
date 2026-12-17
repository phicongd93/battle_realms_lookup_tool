// ======================================================================
// MODULE: tooltips — Tooltip
// Giữ tooltip không tràn ra ngoài màn hình.
// ======================================================================

// Tooltip (i) hệ số giáp, nhãn Tier, thẻ đơn vị counter nằm position:absolute căn giữa theo phần tử gốc.
// Cặp [bộ chọn phần tử gốc, bộ chọn tooltip] cần giữ trong màn hình.
const TIP_PAIRS = [['.info-btn', '.info-tooltip'], ['.counter-item', '.counter-item-tooltip'], ['.tier-tab-btn', '.tier-tab-tooltip']];

// Dịch tooltip theo trục ngang (biến --tip-dx) để không tràn ra ngoài màn hình.
function clampTooltip(host, tipSel) {
    const tip = host.querySelector(':scope > ' + tipSel);
    if (!tip) return;
    tip.style.setProperty('--tip-dx', '0px');
    const r = tip.getBoundingClientRect();
    if (!r.width) return; // đang ẩn
    // Kẹp theo bề rộng bố cục thật của <html> (có thể hẹp hơn clientWidth do thanh cuộn chừa chỗ ở html, vd Chromium headless)
    const vw = Math.min(document.documentElement.clientWidth, document.documentElement.getBoundingClientRect().width), pad = 8;
    let dx = 0;
    if (r.right > vw - pad) dx = (vw - pad) - r.right;
    if (r.left + dx < pad) dx = pad - r.left;
    if (dx) tip.style.setProperty('--tip-dx', Math.round(dx) + 'px');
}

// Khi rê chuột/focus vào phần tử có tooltip: đợi :hover áp dụng xong rồi đo và kẹp tooltip.
function onTipEnter(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    TIP_PAIRS.forEach(([hostSel, tipSel]) => {
        const host = t.closest(hostSel);
        if (host) requestAnimationFrame(() => clampTooltip(host, tipSel)); // chờ :hover/:focus áp dụng xong rồi mới đo
    });
}

// ----------------------------------------------------------------------
// Gắn sự kiện
// ----------------------------------------------------------------------

// Gắn mouseover/focusin để giữ tooltip trong màn hình.
// Được gọi một lần từ startApp() theo thứ tự cố định.
function bindTooltipsEvents() {
    document.addEventListener('mouseover', onTipEnter, { passive: true });
    document.addEventListener('focusin', onTipEnter, { passive: true });
}
