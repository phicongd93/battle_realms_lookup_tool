// ======================================================================
// MODULE: render-helpers — Mảnh HTML dùng chung
// Các đoạn HTML lặp lại ở nhiều tab: chú giải hệ số giáp, thông báo rỗng, tô nổi giá trị.
// Phụ thuộc: i18n
// ======================================================================

// Bọc giá trị trong tooltip bằng thẻ .hl để làm nổi bật khi bật "Làm nổi bật thông số chưa có màu" (mặc định không có tác dụng).
function hlTip(v) { return '<span class="hl">' + v + '</span>'; }

// HTML chú giải hệ số giáp (xanh < 100%, xám = 100%, đỏ > 100%) dùng trong tooltip (i) của tab 1 và 3.
function armorLegendHtml(t) {
    return `
    <strong style="color:var(--accent-color); display:block; margin-bottom:8px; font-size:1.05em;">${t.armorLegendTitle}</strong>
    <div class="legend-item"><span class="legend-color" style="background-color:var(--green);"></span> <span><strong style="color:var(--green);">&lt; 100% (${t.legendGreen}):</strong> ${t.highResDesc}</span></div>
    <div class="legend-item"><span class="legend-color" style="background-color:var(--text-aaa);"></span> <span><strong style="color:var(--text-aaa);">= 100% (${t.legendGrey}):</strong> ${t.neutralDesc}</span></div>
    <div class="legend-item"><span class="legend-color" style="background-color:var(--red);"></span> <span><strong style="color:var(--red);">&gt; 100% (${t.legendRed}):</strong> ${t.weaknessDesc}</span></div>
`;
}

// HTML thông báo "không có đơn vị phù hợp".
function noUnitsHtml(t) { return `<div class="no-attacker-msg">${t.noUnits}</div>`; }
// HTML icon của đơn vị (tự ẩn nếu chưa có file ảnh trong images/units/)
function unitIconHtml(unitId) {
    return `<img class="unit-icon" src="images/units/${escHtml(unitId)}.png" alt="" loading="lazy" onerror="this.style.display='none'">`;
}
