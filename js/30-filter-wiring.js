// ======================================================================
// MODULE: filter-wiring — Nối sự kiện bộ lọc
// Nối ô lọc với hàm vẽ lại và nút Reset từng tab.
// Phụ thuộc: tab-lookup, tab-weakness, tab-compare, dbdiff-controller
// ======================================================================

// Nút Reset: đặt bộ lọc của tab đang mở về mặc định rồi vẽ lại (Tab 2 về nhóm "yếu", Tab 3 về hai đơn vị mặc định, Tab 4 qua resetDbDiffFilters).
function resetCurrentTabFilters() {
    if (activeTabId === 'tabLookup') {
        msSet('stickyClanSelect', [], true);
        populateLookupUnits();
        msSet('stickyUnitSelect', [], true);
        msSet('stickyTierSelect', [], true);
        msSet('stickyCounterTypeSelect', [], true);
        msSet('stickyDisplayClanSelect', CLANS, true); // mặc định: tick cả 4 tộc
        lookupSortPriority = 'defense';
        updateLookupSortBtnLabel();
        renderResults();
    } else if (activeTabId === 'tabWeakness') {
        const catSel = byId('stickyResistanceCategorySelect');
        const unitTypeSel = byId('stickyWeaknessUnitTypeSelect');
        const dispClanSel = byId('stickyWeaknessDisplayClanSelect');
        if (catSel) catSel.value = 'weak';
        msSet('stickyWeaknessDmgSelect', [], true);
        if (unitTypeSel) unitTypeSel.value = 'ALL';
        if (dispClanSel) dispClanSel.value = 'ALL';
        weaknessSortAsc = false;
        updateWeaknessSortBtnLabel();
        renderWeaknessFilter();
    } else if (activeTabId === 'tabCompare') {
        const aSelect = byId('stickyUnitASelect');
        const bSelect = byId('stickyUnitBSelect');
        const spearman = UNITS.find(u => u.name === 'Spearman');
        const bladeAcolyte = UNITS.find(u => u.name === 'Blade Acolyte');
        if (aSelect && spearman) aSelect.value = spearman.id;
        if (bSelect && bladeAcolyte) bSelect.value = bladeAcolyte.id;
        renderComparison();
    } else if (activeTabId === 'tabDbDiff') {
        resetDbDiffFilters();
    }
}

// ----------------------------------------------------------------------
// Gắn sự kiện
// ----------------------------------------------------------------------

// Nối từng ô lọc của thanh sticky với hàm vẽ lại tương ứng; đổi tộc ở Tab 1 nạp lại danh sách đơn vị; đổi nhóm kháng ở Tab 2 đặt chiều sắp xếp mặc định (nhóm "mạnh" tăng dần).
// Được gọi một lần từ startApp() theo thứ tự cố định.
function bindFilterWiringEvents() {
    // Event Listeners cho các bộ lọc trên thanh sticky
    byId('stickyClanSelect').addEventListener('change', () => {
        populateLookupUnits();
        renderResults();
    });
    byId('stickyUnitSelect').addEventListener('change', renderResults);
    byId('stickyTierSelect').addEventListener('change', renderResults);
    byId('stickyCounterTypeSelect').addEventListener('change', renderResults);
    byId('stickyDisplayClanSelect').addEventListener('change', renderResults);
    byId('stickyResistanceCategorySelect').addEventListener('change', () => {
        const cat = byId('stickyResistanceCategorySelect').value;
        weaknessSortAsc = (cat === 'strong');
        updateWeaknessSortBtnLabel();
        renderWeaknessFilter();
    });
    byId('stickyWeaknessDmgSelect').addEventListener('change', renderWeaknessFilter);
    byId('stickyWeaknessUnitTypeSelect').addEventListener('change', renderWeaknessFilter);
    byId('stickyWeaknessDisplayClanSelect').addEventListener('change', renderWeaknessFilter);
    byId('stickyUnitASelect').addEventListener('change', renderComparison);
    byId('stickyUnitBSelect').addEventListener('change', renderComparison);
}
