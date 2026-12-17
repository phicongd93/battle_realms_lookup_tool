// ======================================================================
// MODULE: tab-weakness — Tab 2 — Bộ lọc kháng
// Lọc đơn vị theo mức kháng với từng loại sát thương.
// Phụ thuộc: combat-calc, card-virtualization
// ======================================================================

// ----------------------------------------------------------------------
// Sắp xếp
// ----------------------------------------------------------------------

// Vùng kết quả của Tab 2.
const weaknessOutput = byId('weaknessOutput');

// Tab 2 đang sắp xếp tăng dần?
let weaknessSortAsc = false;

// Cập nhật nhãn nút sắp xếp Tab 2.
function updateWeaknessSortBtnLabel() {
    const btn = byId('stickyWeaknessSortBtn');
    if (!btn) return;
    const t = TRANSLATIONS[currentLang];
    btn.textContent = weaknessSortAsc ? t.sortAscBtn : t.sortDescBtn;
}

// Đảo chiều sắp xếp Tab 2 rồi vẽ lại.
function toggleWeaknessSort() {
    weaknessSortAsc = !weaknessSortAsc;
    updateWeaknessSortBtnLabel();
    renderWeaknessFilter();
}

// ----------------------------------------------------------------------
// Vẽ kết quả
// ----------------------------------------------------------------------

// HTML thẻ một đơn vị trong Tab 2 với hệ số giáp của loại sát thương đang xét: > 100% = mutual (đỏ), < 100% = safe (xanh), = 100% = risky (vàng); kèm tooltip.
function renderWeaknessUnitCard(u, dmgKey, dmgLabel, t) {
    const mult = u.armor[dmgKey];
    const multPercent = (mult * 100).toFixed(0);
    const atkMode = isMissileAttacker(u) ? t.missile : t.melee;
    const primDmgName = u.damageType ? (t[u.damageType] || u.damageType) : 'N/A';

    let riskClass = 'risky';
    let multColor = 'var(--amber)';
    if (mult > 1.0) {
        riskClass = 'mutual';
        multColor = 'var(--red)';
    } else if (mult < 1.0) {
        riskClass = 'safe';
        multColor = 'var(--green)';
    }

    const tooltipText = t.weaknessTooltip
        .replace('{unit}', () => u.nameH)
        .replace('{mult}%', hlTip(multPercent + '%'))
        .replace('{dmg}', hlTip(dmgLabel))
        .replace('{atkMode}', atkMode)
        .replace('{primDmg}', hlTip(primDmgName));

    return `
        <div class="counter-item ${riskClass}">
            <div class="counter-header-row">
                <span class="counter-unit-wrap">${unitIconHtml(u.id)}<span class="counter-unit-name">${u.nameH}</span></span>
                <span class="damage-badge" style="color: ${multColor};">${multPercent}%</span>
            </div>
            <div class="counter-detail">${atkMode} • <span class="hl" style="text-transform: capitalize;">${primDmgName}</span></div>
            <div class="exchange-stats">
                <span>${t.damageTakenLabel} <strong style="color: ${multColor};">${multPercent}%</strong></span>
                <span style="text-transform: capitalize; color: var(--text-aaa);">${dmgLabel}</span>
            </div>
            <span class="counter-item-tooltip">${tooltipText}</span>
        </div>
    `;
}

// Vẽ toàn bộ kết quả Tab 2: lọc đơn vị có giáp >= 100% (nhóm "yếu") hoặc < 100% (nhóm "mạnh") với từng loại sát thương đã chọn, theo loại đơn vị và tộc, sắp theo hệ số rồi theo tên. Có chữ ký trạng thái để bỏ qua khi không có gì đổi.
function renderWeaknessFilter() {
    const unitTypeSelect = byId('stickyWeaknessUnitTypeSelect');
    const catSelect = byId('stickyResistanceCategorySelect');
    const dispClanSelect = byId('stickyWeaknessDisplayClanSelect');

    if (!unitTypeSelect || !catSelect || !weaknessOutput) return;
    updateWeaknessSortBtnLabel();

    const cat = catSelect.value;
    const unitTypeFilter = unitTypeSelect.value;
    const selectedDisplayClan = dispClanSelect ? dispClanSelect.value : 'ALL';
    const selDmg = msGet('stickyWeaknessDmgSelect');

    // Chống vẽ lại DOM khi bấm Reset mà bộ lọc vốn đang ở mặc định
    const currentSig = JSON.stringify({
    activeDatasetKey, currentLang, weaknessSortAsc, hasFireSupport,
    cat, unitTypeFilter, selectedDisplayClan, selDmg
    });
    if (weaknessOutput.dataset.sig === currentSig && weaknessOutput.firstChild) return;
    weaknessOutput.dataset.sig = currentSig;

    const t = TRANSLATIONS[currentLang];
    const titleText = (cat === 'weak') ? t.weaknessResultTitle : t.strongResultTitle;

    // Loại sát thương: ô dropdown checkbox ([] = tất cả 5–6 loại tùy dữ liệu)
    const ALL_DMG_TYPES = hasFireSupport
        ? ['cutting', 'blunt', 'piercing', 'explosive', 'magical', 'fire']
        : ['cutting', 'blunt', 'piercing', 'explosive', 'magical'];
    const dmgKeys = selDmg.length ? ALL_DMG_TYPES.filter(k => selDmg.includes(k)) : ALL_DMG_TYPES;

    // Lọc theo loại đơn vị (cận chiến / tầm xa / tất cả).
    const baseUnits = UNITS.filter(u => {
        if (unitTypeFilter === 'MELEE' && isMissileAttacker(u)) return false;
        if (unitTypeFilter === 'MISSILE' && !isMissileAttacker(u)) return false;
        return true;
    });
    // Điều kiện vào danh sách: nhóm "yếu" = giáp >= 100%; nhóm "mạnh" = giáp < 100%.
    const passes = (u, dKey) => {
        const mult = u.armor[dKey];
        if (mult === undefined) return false;
        return cat === 'weak' ? mult >= 1.0 : mult < 1.0;
    };
    // Sắp theo hệ số giáp (tăng/giảm theo nút sắp xếp); bằng nhau thì theo tên.
    const sortFn = dKey => (a, b) => {
        if (a.armor[dKey] !== b.armor[dKey]) {
            return weaknessSortAsc ? (a.armor[dKey] - b.armor[dKey]) : (b.armor[dKey] - a.armor[dKey]);
        }
        return a.name.localeCompare(b.name);
    };

    if (selectedDisplayClan !== 'ALL') {
        // Hiển thị 1 tộc: mỗi loại sát thương đã chọn là 1 cột
        const clanUnitsBase = baseUnits.filter(u => u.clan === selectedDisplayClan);
        const titleDmg = selDmg.length ? dmgKeys.map(k => t[k] || k).join(', ') : (L('All', 'Tất cả'));
        let html = `
            <div class="target-card">
                <div class="target-header">
                    <div>
                        <span class="target-name">${titleText}: <span style="color: var(--accent-color); text-transform: capitalize;">${titleDmg}</span></span>
                    </div>
                    <span class="clan-badge clan-${selectedDisplayClan}">${getClanBadgeText(selectedDisplayClan)}</span>
                </div>
                <div class="dmg-5-grid${dmgKeys.length !== 5 ? ' n' + dmgKeys.length : ''}">
        `;

        dmgKeys.forEach(dKey => {
            const dLabel = t[dKey] || dKey;
            const colUnits = clanUnitsBase.filter(u => passes(u, dKey)).sort(sortFn(dKey));

            html += `
                <div class="clan-column">
                    <div class="clan-column-header clan-${selectedDisplayClan}" style="text-transform: capitalize;">${dLabel} (${colUnits.length})</div>
            `;

            if (colUnits.length === 0) {
                html += noUnitsHtml(t);
            } else {
                colUnits.forEach(u => {
                    html += renderWeaknessUnitCard(u, dKey, dLabel, t);
                });
            }

            html += `</div>`;
        });

        html += `
                </div>
            </div>
        `;

        weaknessOutput.innerHTML = html;
        setupCardVirtualization(weaknessOutput);
        return;
    }

    // Hiển thị tất cả tộc: mỗi loại sát thương đã chọn là 1 thẻ, bên trong chia cột theo tộc
    let html = '';
    dmgKeys.forEach(dKey => {
        const dmgLabel = t[dKey] || dKey;
        const matchingUnits = baseUnits.filter(u => passes(u, dKey));

        html += `
        <div class="target-card">
            <div class="target-header">
                <div>
                    <span class="target-name">${titleText}: <span style="color: var(--accent-color); text-transform: capitalize;">${dmgLabel}</span></span>
                </div>
                <div class="counter-detail">
                    <strong>${matchingUnits.length}</strong> ${L('units', 'đơn vị')}
                </div>
            </div>
            <div class="clan-grid">
        `;

        CLANS.forEach(clanName => {
            const clanUnits = matchingUnits.filter(u => u.clan === clanName).sort(sortFn(dKey));

            html += `
            <div class="clan-column">
                <div class="clan-column-header clan-${clanName}">${getClanHeaderText(clanName)} (${clanUnits.length})</div>
        `;

            if (clanUnits.length === 0) {
                html += noUnitsHtml(t);
            } else {
                clanUnits.forEach(u => {
                    html += renderWeaknessUnitCard(u, dKey, dmgLabel, t);
                });
            }

            html += `</div>`;
        });

        html += `
            </div>
        </div>
    `;
    });

    weaknessOutput.innerHTML = html;
    setupCardVirtualization(weaknessOutput);
}
