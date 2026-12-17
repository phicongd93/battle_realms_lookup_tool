// ======================================================================
// MODULE: tab-lookup — Tab 1 — Tra cứu khắc chế
// Chọn mục tiêu, tính và vẽ các nhóm đơn vị khắc chế theo Tier.
// Phụ thuộc: utils, render-helpers, combat-calc, card-virtualization
// ======================================================================

// ----------------------------------------------------------------------
// Chọn mục tiêu và vẽ kết quả
// ----------------------------------------------------------------------

// Vùng kết quả của Tab 1.
const resultOutput = byId('resultOutput');

// Chuyển giữa các tab Tier 1/2/3 trong một thẻ mục tiêu.
function switchTierTab(btnEl, tierIdx) {
    const card = btnEl.closest('.target-card');
    if (!card) return;
    card.querySelectorAll('.tier-tab-btn').forEach(b => b.classList.remove('active'));
    btnEl.classList.add('active');
    card.querySelectorAll('.tier-panel').forEach(p => {
        p.classList.toggle('active', parseInt(p.getAttribute('data-tier-idx'), 10) === tierIdx);
    });
}

// Nạp danh sách đơn vị mục tiêu cho ô "Target Unit" (lọc theo tộc đang chọn, giữ các đơn vị còn hợp lệ).
function populateLookupUnits() {
    const selectedClans = msGet('stickyClanSelect');
    const pairs = [];
    UNITS.forEach(u => {
        if (!selectedClans.length || selectedClans.includes(u.clan)) pairs.push([u.id, `[${u.clan}] ${u.name}`]);
    });
    msSetOptions('stickyUnitSelect', pairs); // giữ các đơn vị đã tick nếu còn nằm trong tộc đang lọc
}

// Dựng HTML các cột tộc (theo ô "Display List") của một thẻ mục tiêu. Mỗi mục counter có lớp rủi ro: safe (netScore >= 0), risky (-0.5 <= netScore < 0), mutual (netScore < -0.5) và tooltip giải thích hai chiều sát thương (có/không có kỹ năng đánh trả).
function renderClanColumnsForTwoWay(evaluatedItems, targetUnit) {
    const displayClans = msGet('stickyDisplayClanSelect');
    const clansToRender = displayClans.length ? CLANS.filter(c => displayClans.includes(c)) : CLANS;
    const gridClass = clansToRender.length === CLANS.length ? 'clan-grid' : 'clan-grid cols-' + clansToRender.length;
    let html = `<div class="${gridClass}">`;
    const t = TRANSLATIONS[currentLang];
    
    clansToRender.forEach(clanName => {
        const clanItems = evaluatedItems.filter(x => x.attacker.clan === clanName);
        
        html += `
            <div class="clan-column">
                <div class="clan-column-header clan-${clanName}">${getClanHeaderText(clanName)}</div>
        `;

        if (clanItems.length === 0) {
            html += noUnitsHtml(t);
        } else {
            clanItems.forEach(item => {
                const atk = item.attacker;
                const attackMode = item.attackMode === 'SKILL' ? t.skill : (item.attackMode === 'MISSILE' ? t.missile : t.melee);
                const effDmg = item.effectiveDmgType || atk.damageType;
                const dmgName = t[effDmg] || effDmg;
                
                const primaryThreat = item.incomingThreats.find(th => !th.isSkill) || item.incomingThreats[0];
                const skillThreat = item.incomingThreats.find(th => th.isSkill);

                const primTakesVal = (primaryThreat.mult * 100).toFixed(0);
                const primDmgName = t[primaryThreat.dmgType] || primaryThreat.dmgType;

                let takesDisplayHtml = "";
                let tooltipText = "";

                if (skillThreat) {
                    const skillTakesVal = (skillThreat.mult * 100).toFixed(0);
                    const skillDmgName = t[skillThreat.dmgType] || skillThreat.dmgType;
                    takesDisplayHtml = `<strong style="color:var(--purple-text);">${skillTakesVal}%</strong> <span style="font-size:0.85em; color:var(--purple-text);">(${t.skillShort})</span> | <strong style="color:var(--red);">${primTakesVal}%</strong> <span style="font-size:0.85em; color:var(--text-aaa);">(${t.primShort})</span>`;
                    
                    tooltipText = t.counterTooltipTwoWay
                        .replace('{attacker}', () => atk.nameH)
                        .replace('{atkMode}', attackMode)
                        .replace('{deals}%', hlTip((item.dmgDealt * 100).toFixed(0) + '%'))
                        .replace('{atkDmg}', hlTip(dmgName))
                        .replace('{target}', () => targetUnit.nameH)
                        .replace('{primTakes}%', hlTip(primTakesVal + '%'))
                        .replace('{primDmg}', hlTip(primDmgName))
                        .replace('{skillTakes}%', hlTip(skillTakesVal + '%'))
                        .replace('{skillDmg}', hlTip(skillDmgName));
                } else {
                    takesDisplayHtml = `<strong style="color:var(--red);">${primTakesVal}%</strong> <span style="font-size:0.85em; color:var(--text-aaa);">(${t.primShort})</span>`;
                    const targetSourceLabel = isMissileAttacker(targetUnit) ? t.missile : t.melee;
                    tooltipText = t.counterTooltipOneWay
                        .replace('{attacker}', () => atk.nameH)
                        .replace('{atkMode}', attackMode)
                        .replace('{deals}%', hlTip((item.dmgDealt * 100).toFixed(0) + '%'))
                        .replace('{atkDmg}', hlTip(dmgName))
                        .replace('{target}', () => targetUnit.nameH)
                        .replace('{takes}%', hlTip(primTakesVal + '%'))
                        .replace('{targetDmg}', hlTip(primDmgName))
                        .replace('{targetSource}', targetSourceLabel);
                }
                
                let riskClass = 'safe';
                if (item.netScore < -0.5) riskClass = 'mutual';
                else if (item.netScore < 0.0) riskClass = 'risky';

                html += `
                    <div class="counter-item ${riskClass}">
                        <div class="counter-header-row">
                            <span class="counter-unit-wrap">${unitIconHtml(atk.id)}<span class="counter-unit-name">${atk.nameH}</span></span>
                            <span class="damage-badge" style="text-transform: capitalize;">${dmgName}</span>
                        </div>
                        <div class="counter-detail">${attackMode}</div>
                        <div class="exchange-stats">
                            <span>${t.deals} <strong style="color:var(--green);">${(item.dmgDealt * 100).toFixed(0)}%</strong></span>
                            <span>${t.takes} ${takesDisplayHtml}</span>
                        </div>
                        <span class="counter-item-tooltip">${tooltipText}</span>
                    </div>
                `;
            });
        }

        html += `</div>`;
    });

    html += '</div>';
    return html;
}

// Khóa/mở khóa ô lọc 3, 4, 6 khi ô 5 (Display List) không có tộc nào được tick.
function syncLookupControlsState() {
    const hasDisplayClans = msGet('stickyDisplayClanSelect').length > 0;
    const disable = !hasDisplayClans;
    const lockTip = L(
        'Locked: select at least 1 clan in "5. Display List" to enable.',
        'Đang khóa: chọn ít nhất 1 tộc ở mục "5. Danh sách hiển thị" để sử dụng.'
    );

    // Khóa & gắn tooltip cho ô 3 (Kiểu đánh khắc chế) và ô 4 (Mức độ hiệu quả)
    ['stickyCounterTypeSelect', 'stickyTierSelect'].forEach(id => {
        const host = byId(id);
        if (!host) return;
        host.classList.toggle('is-disabled', disable);
        const btn = host.querySelector('.msel-btn');
        if (btn) {
            btn.disabled = disable;
            if (disable) {
                btn.title = lockTip;
            } else {
                msRender(id); // Khôi phục lại tooltip hiển thị nội dung đã chọn ban đầu
            }
        }
        if (disable && msOpenId === id) msClose();
    });

    // Khóa & gắn tooltip cho ô 6 (Thứ tự sắp xếp)
    const sortBtn = byId('stickyLookupSortBtn');
    if (sortBtn) {
        sortBtn.disabled = disable;
        sortBtn.title = disable ? lockTip : '';
    }
}

// Vẽ toàn bộ kết quả Tab 1: một thẻ cho mỗi mục tiêu, gồm tiêu đề, bảng hệ số giáp và phần phân tích khắc chế theo Tier (từng bước xem chú thích bên trong).
// Có chữ ký trạng thái (dataset.sig): nếu bộ lọc/ngôn ngữ/bộ dữ liệu không đổi thì bỏ qua, không dựng lại DOM.
function renderResults() {
    syncLookupControlsState();

    const selectedUnitIds = msGet('stickyUnitSelect');
    const selectedClans = msGet('stickyClanSelect');
    const displayClans = msGet('stickyDisplayClanSelect');
    const tierSel = msGet('stickyTierSelect');
    const attackTypeFilter = msGet('stickyCounterTypeSelect');
    const t = TRANSLATIONS[currentLang];

    // Tạo chữ ký trạng thái hiện tại để tránh vẽ lại DOM nếu không có gì thay đổi
    const currentSig = JSON.stringify({
        activeDatasetKey, currentLang, lookupSortPriority, hasFireSupport,
        selectedUnitIds, selectedClans, displayClans, tierSel, attackTypeFilter
    });
    if (resultOutput.dataset.sig === currentSig && resultOutput.firstChild) return;
    resultOutput.dataset.sig = currentSig;

    resultOutput.innerHTML = '';

    // Mục tiêu: đơn vị được chọn > đơn vị thuộc tộc đã lọc > mọi đơn vị.
    let targetUnits = UNITS;
    if (selectedUnitIds.length) {
        targetUnits = UNITS.filter(u => selectedUnitIds.includes(u.id));
    } else if (selectedClans.length) {
        targetUnits = UNITS.filter(u => selectedClans.includes(u.clan));
    }

    const fragment = document.createDocumentFragment();
    // Không tick tộc nào ở ô "Display List" thì chỉ hiện bảng giáp, bỏ phần phân tích khắc chế.
    const showAnalysis = displayClans.length > 0;
    const isSingleClanDisplay = displayClans.length === 1;

    targetUnits.forEach(unit => {
        const tiers = showAnalysis ? getTwoWayCountersForUnit(unit) : [];
        const card = document.createElement('div');
        card.className = 'target-card';

        // Tên loại sát thương thô (Piercing, Blunt...) -> tiếng Việt khi giao diện đang là tiếng Việt.
        const meleeText = dmgText(unit.melee);
        const missileText = dmgText(unit.missile);
        const skillText = dmgText(unit.skill);

        const primDmgName = unit.damageType ? (t[unit.damageType] || unit.damageType) : 'N/A';
        const korilNote = unit.rangedImmune ? `<br><span style="color:var(--green); font-style:italic;">${rangedImmuneNote(unit)}</span>` : '';
        const leafNote = (unit.skillMeleeOnly && unit.skillDamageType) ? `<br><span style="color:var(--amber); font-style:italic;">${t.leafDiscipleSkillNote}</span>` : '';

        let html = `
            <div class="target-header">
                <div>
                    ${unitIconHtml(unit.id)}<span class="target-name">${unit.nameH}</span>
                    <span class="clan-badge clan-${unit.clan}">${getClanBadgeText(unit.clan)}</span>
                </div>
                <div class="counter-detail" style="text-align: right;">
                    ${L('Melee', 'Cận chiến')}: <strong class="hl">${meleeText}</strong> | ${L('Missile', 'Tầm xa')}: <strong class="hl">${missileText}</strong> | ${L('Skill', 'Kỹ năng')}: <strong class="hl">${skillText}</strong><br>
                    ${t.primaryAttack} <strong class="hl" style="text-transform: capitalize;">${primDmgName}</strong> ${unit.meleePrimary ? `<span style="color:var(--red);">${t.meleeException}</span>` : ''}${korilNote}${leafNote}
                </div>
            </div>

            <div style="margin-top: 10px; font-size: 0.85em; font-weight: bold; color: var(--accent-color); display: flex; align-items: center;">${t.armorMultTitle} <span class="info-btn" tabindex="0">i<span class="info-tooltip">${armorLegendHtml(t)}</span></span></div>
            <table class="stats-table" style="margin-top: 5px;">
                <tr>
                    <th>${L('Cutting', 'Cắt (Cutting)')}</th>
                    <th>${L('Blunt', 'Cùn (Blunt)')}</th>
                    <th>${L('Piercing', 'Xuyên (Piercing)')}</th>
                    <th>${L('Explosive', 'Nổ (Explosive)')}</th>
                    <th>${L('Magical', 'Phép (Magical)')}</th>
                    ${hasFireSupport ? `<th>${L('Fire', 'Lửa (Fire)')}</th>` : ''}
                </tr>
                <tr>
                    <td class="${unit.armor.cutting > 1 ? 'weakness' : unit.armor.cutting < 1 ? 'resistance' : 'neutral'}">${(unit.armor.cutting * 100).toFixed(0)}%</td>
                    <td class="${unit.armor.blunt > 1 ? 'weakness' : unit.armor.blunt < 1 ? 'resistance' : 'neutral'}">${(unit.armor.blunt * 100).toFixed(0)}%</td>
                    <td class="${unit.armor.piercing > 1 ? 'weakness' : unit.armor.piercing < 1 ? 'resistance' : 'neutral'}">${(unit.armor.piercing * 100).toFixed(0)}%</td>
                    <td class="${unit.armor.explosive > 1 ? 'weakness' : unit.armor.explosive < 1 ? 'resistance' : 'neutral'}">${(unit.armor.explosive * 100).toFixed(0)}%</td>
                    <td class="${unit.armor.magical > 1 ? 'weakness' : unit.armor.magical < 1 ? 'resistance' : 'neutral'}">${(unit.armor.magical * 100).toFixed(0)}%</td>
                    ${hasFireSupport ? `<td class="${(unit.armor.fire ?? 1) > 1 ? 'weakness' : (unit.armor.fire ?? 1) < 1 ? 'resistance' : 'neutral'}">${((unit.armor.fire ?? 1) * 100).toFixed(0)}%</td>` : ''}
                </tr>
            </table>

            ${showAnalysis ? `<h4 style="margin: 15px 0 10px 0; color: var(--accent-color);">
                ${t.combatExchangeTitle}
            </h4>` : ''}
        `;

        // Phần phân tích khắc chế: ẩn / các Tier xếp cạnh nhau (1 tộc) / các Tier thành tab (nhiều tộc) / không có đơn vị phù hợp.
        if (!showAnalysis) {
            // không hiển thị phần phân tích
        } else if (tiers.length > 0) {
            if (isSingleClanDisplay) {
                html += `<div class="single-clan-tiers-grid cols-${tiers.length}">`;
                tiers.forEach(tier => {
                    html += `
                        <div class="tier-group">
                            <div class="tier-title ${tier.class}" style="display: block; text-align: center;">
                                ${tier.title}<br>
                                <span style="font-size: 0.82em; font-weight: normal; opacity: 0.85;">${tier.desc}</span>
                            </div>
                            ${renderClanColumnsForTwoWay(tier.items, unit)}
                        </div>
                    `;
                });
                html += `</div>`;
            } else {
                html += `<div class="tier-tabs-row">`;
                tiers.forEach((tier, idx) => {
                    const activeClass = idx === 0 ? 'active' : '';
                    html += `
                        <div class="tier-tab-btn ${tier.class} ${activeClass}" onclick="switchTierTab(this, ${idx})">
                            ${tier.title}
                            <span class="tier-tab-tooltip">${tier.desc}</span>
                        </div>
                    `;
                });
                html += `</div>`;

                tiers.forEach((tier, idx) => {
                    const activeClass = idx === 0 ? 'active' : '';
                    html += `
                        <div class="tier-panel tier-panel-${escHtml(unit.id)} ${activeClass}" data-tier-idx="${idx}">
                            ${renderClanColumnsForTwoWay(tier.items, unit)}
                        </div>
                    `;
                });
            }
        } else {
            html += noUnitsHtml(t);
        }

        card.innerHTML = html;
        fragment.appendChild(card);
    });
    resultOutput.appendChild(fragment);
    setupCardVirtualization();
}

// ----------------------------------------------------------------------
// Sắp xếp
// ----------------------------------------------------------------------

// Ưu tiên sắp xếp Tab 1: 'defense' (phòng thủ trước) hoặc 'damage' (sát thương trước).
let lookupSortPriority = 'defense';

// Cập nhật nhãn nút sắp xếp Tab 1.
function updateLookupSortBtnLabel() {
    const btn = byId('stickyLookupSortBtn');
    if (!btn) return;
    const t = TRANSLATIONS[currentLang];
    btn.textContent = (lookupSortPriority === 'defense') ? t.lookupSortDefenseBtn : t.lookupSortDamageBtn;
}

// Đảo ưu tiên sắp xếp Tab 1 rồi vẽ lại.
function toggleLookupSort() {
    lookupSortPriority = (lookupSortPriority === 'defense') ? 'damage' : 'defense';
    updateLookupSortBtnLabel();
    renderResults();
}
