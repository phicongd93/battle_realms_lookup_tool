// ======================================================================
// MODULE: filter-state — Trạng thái bộ lọc
// Tô sáng ô lọc có giá trị, badge đếm điều kiện, nút xóa ô nhập.
// Phụ thuộc: multiselect
// ======================================================================

// Tô sáng ô lọc đang có giá trị và cập nhật badge tổng số điều kiện trên thanh sticky.
// Quy ước đếm: dropdown checkbox = số mục đã tick; dropdown thường = 1 nếu khác "ALL"/"DEFAULT"; ô nhập chữ/số = 1 nếu có nội dung; nút sắp xếp không tính.
// Chỉ quét nhóm bộ lọc của tab đang hiển thị (activeTabId) để tiết kiệm truy vấn DOM.
function updateFilterStates() {
    refreshClearButtons();
    let total = 0;
    const activeGrp = document.querySelector(`.tab-filter-group[data-tab="${activeTabId}"]`);
    if (activeGrp) {
        activeGrp.querySelectorAll('.select-group').forEach(g => {
            let n = 0;
            g.querySelectorAll('.msel').forEach(m => { n += msCount(m.id); });
            g.querySelectorAll('select').forEach(s => {
                const has = !!s.value && s.value !== 'ALL' && s.value !== 'DEFAULT';
                s.classList.toggle('has-val', has);
                if (has) n++;
            });
            g.querySelectorAll('input[type="text"], input[type="number"]').forEach(i => {
                const has = i.value.trim() !== '' && !(i.type === 'number' && !(parseFloat(i.value) > 0));
                i.classList.toggle('has-val', has);
                if (has) n++;
            });
            g.classList.toggle('is-active', n > 0);
            total += n;
        });
    }
    const b = byId('stickyBadge');
    if (b) {
        b.textContent = total;
        b.hidden = total === 0;
        const tip = L('Total selected conditions: ', 'Tổng số điều kiện đã chọn: ') + total;
        b.title = tip;
        b.setAttribute('aria-label', tip);
    }
}

// Hiện nút xóa chỉ khi ô nhập có nội dung (gọi từ updateFilterStates).
function refreshClearButtons() {
    document.querySelectorAll('.input-clear-btn').forEach(b => {
        const i = byId(b.getAttribute('data-clear-for'));
        b.hidden = !(i && (i.value !== '' || (i.validity && i.validity.badInput))); // ô số: chữ không hợp lệ (vd 'e') có value '' nhưng vẫn đang hiện chữ
    });
}
