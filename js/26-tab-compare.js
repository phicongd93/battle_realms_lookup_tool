// ======================================================================
// MODULE: tab-compare — Tab 3 — So sánh 1v1
// So sánh hai đơn vị và đưa ra kết luận ưu thế giáp.
// Phụ thuộc: combat-calc
// ======================================================================

// Vùng kết quả của Tab 3.
const compareOutput = byId('compareOutput');

// Nạp danh sách đơn vị vào 2 ô chọn của Tab 3 (dùng DocumentFragment để cập nhật DOM), giữ lựa chọn hợp lệ hoặc đặt mặc định.
function populateCompareDropdowns() {
    const aSelect = byId('stickyUnitASelect');
    const bSelect = byId('stickyUnitBSelect');
    if (!aSelect || !bSelect) return;
    
    const prevA = aSelect.value, prevB = bSelect.value;
    const fragA = document.createDocumentFragment();
    const fragB = document.createDocumentFragment();
    
    UNITS.forEach((u) => {
        const optA = document.createElement('option');
        optA.value = u.id;
        optA.textContent = `[${u.clan}] ${u.name}`;
        
        const optB = document.createElement('option');
        optB.value = u.id;
        optB.textContent = `[${u.clan}] ${u.name}`;

        fragA.appendChild(optA);
        fragB.appendChild(optB);
    });

    aSelect.innerHTML = '';
    bSelect.innerHTML = '';
    aSelect.appendChild(fragA);
    bSelect.appendChild(fragB);

    const spearman = UNITS.find(u => u.name === 'Spearman');
    const bladeAcolyte = UNITS.find(u => u.name === 'Blade Acolyte');

    if (spearman) aSelect.value = spearman.id;
    if (bladeAcolyte) bSelect.value = bladeAcolyte.id;
    if (prevA && UNITS.some(u => u.id === prevA)) aSelect.value = prevA;
    if (prevB && UNITS.some(u => u.id === prevB)) bSelect.value = prevB;
}

// Vẽ Tab 3: so sánh A với B theo cả hai chiều (đòn đánh chính và kỹ năng) rồi kết luận ưu thế giáp; nếu HTML không đổi so với lần vẽ trước thì giữ nguyên DOM.
// Quy tắc phân thắng bại và các nhánh của câu kết luận được giải thích ngay trong thân hàm.
function renderComparison() {
    const unitA = UNITS.find(u => u.id === getVal('stickyUnitASelect'));
    const unitB = UNITS.find(u => u.id === getVal('stickyUnitBSelect'));

    if (!unitA || !unitB) return;
    const t = TRANSLATIONS[currentLang];

    // Hai chiều theo đòn đánh chính: A -> B và B -> A.
    const dmgAToBType = unitA.damageType;
    const multAToB = getDamageMultiplier(unitA, unitB, false);
    const dmgAToBPercent = (multAToB * 100).toFixed(0);

    const dmgBToAType = unitB.damageType;
    const multBToA = getDamageMultiplier(unitB, unitA, false);
    const dmgBToAPercent = (multBToA * 100).toFixed(0);

    // Kỹ năng của A: không tính nếu kỹ năng chỉ cận chiến mà B là đơn vị tầm xa.
    const skillAMeleeBlocked = Boolean(unitA.skillDamageType) && unitA.skillMeleeOnly && isMissileAttacker(unitB);
    const hasSkillA = Boolean(unitA.skillDamageType) && !skillAMeleeBlocked;
    const multSkillAToB = hasSkillA ? getDamageMultiplier(unitA, unitB, true) : null;
    const skillAToBPercent = hasSkillA ? (multSkillAToB * 100).toFixed(0) : null;
    const skillADmgName = unitA.skillDamageType ? (t[unitA.skillDamageType] || unitA.skillDamageType) : '';

    // Kỹ năng của B: tương tự.
    const skillBMeleeBlocked = Boolean(unitB.skillDamageType) && unitB.skillMeleeOnly && isMissileAttacker(unitA);
    const hasSkillB = Boolean(unitB.skillDamageType) && !skillBMeleeBlocked;
    const multSkillBToA = hasSkillB ? getDamageMultiplier(unitB, unitA, true) : null;
    const skillBToAPercent = hasSkillB ? (multSkillBToA * 100).toFixed(0) : null;
    const skillBDmgName = unitB.skillDamageType ? (t[unitB.skillDamageType] || unitB.skillDamageType) : '';

    // Kết luận xét ĐÒN ĐÁNH CHÍNH trước vì có thể sử dụng liên tục: bên nhận ít sát thương hơn từ đòn đánh chính của đối phương thắng.
    // Chỉ khi đòn đánh chính ngang nhau mới xét tới KỸ NĂNG (bị giới hạn bởi mana, số lần dùng...): bên nhận ít sát thương hơn từ kỹ năng
    // của đối phương thắng (đối phương không có kỹ năng gây sát thương thì coi như nhận 0%). Vẫn bằng nhau thì NGANG BẰNG.
    const sameVal = (p, q) => Math.abs(p - q) < 1e-9;
    const skillIntoA = hasSkillB ? multSkillBToA : 0;
    const skillIntoB = hasSkillA ? multSkillAToB : 0;
    let winner = 'TIE';
    if (!sameVal(multBToA, multAToB)) winner = multBToA < multAToB ? 'A' : 'B';
    else if (!sameVal(skillIntoA, skillIntoB)) winner = skillIntoA < skillIntoB ? 'A' : 'B';

    // Tiêu đề kết luận theo bên thắng (hoặc ngang bằng).
    let verdictTitleText = '';
    if (winner === 'A') {
        verdictTitleText = currentLang === 'vi' ? `🛡️ KẾT LUẬN: ${unitA.name.toUpperCase()} CÓ ƯU THẾ HƠN` : `🛡️ VERDICT: ${unitA.name.toUpperCase()} HAS THE ADVANTAGE`;
    } else if (winner === 'B') {
        verdictTitleText = currentLang === 'vi' ? `🛡️ KẾT LUẬN: ${unitB.name.toUpperCase()} CÓ ƯU THẾ HƠN` : `🛡️ VERDICT: ${unitB.name.toUpperCase()} HAS THE ADVANTAGE`;
    } else {
        verdictTitleText = currentLang === 'vi' ? `⚖️ KẾT LUẬN: NGANG BẰNG` : `⚖️ VERDICT: EQUAL`;
    }

    // Câu kết luận chi tiết (HTML, song ngữ).
    let conclusionHtml = '';
    const attackTermB = getOpponentAttackTerm(unitB, currentLang);
    const attackTermA = getOpponentAttackTerm(unitA, currentLang);

    // X = bên có lợi thế (hòa thì lấy A), Y = bên còn lại. Vì đòn chính được xét trước nên X luôn kháng đòn chính tốt hơn hoặc ngang Y.
    const isATieOrBetter = winner !== 'B';
    const X = isATieOrBetter ? unitA : unitB;
    const Y = isATieOrBetter ? unitB : unitA;
    const xTakesPrim = isATieOrBetter ? dmgBToAPercent : dmgAToBPercent;
    const yTakesPrim = isATieOrBetter ? dmgAToBPercent : dmgBToAPercent;
    const xMultPrim = isATieOrBetter ? multBToA : multAToB;
    const yMultPrim = isATieOrBetter ? multAToB : multBToA;
    const yAttackTerm = isATieOrBetter ? attackTermB : attackTermA;
    const yHasSkill = isATieOrBetter ? hasSkillB : hasSkillA;
    const xTakesSkill = isATieOrBetter ? skillBToAPercent : skillAToBPercent;
    const yTakesSkill = isATieOrBetter ? skillAToBPercent : skillBToAPercent;
    const xMultSkill = isATieOrBetter ? multSkillBToA : multSkillAToB;
    const yMultSkill = isATieOrBetter ? multSkillAToB : multSkillBToA;
    const primEqual = sameVal(xMultPrim, yMultPrim);

    // Miễn nhiễm tầm xa (trừ các đơn vị trong rangedImmuneExcept): bên kia là đơn vị tầm xa thì không gây được sát thương.
    const korilImmuneVsB = (unitA.rangedImmune && isMissileAttacker(unitB) && !unitA.rangedImmuneExcept.includes(unitB.id));
    const korilImmuneVsA = (unitB.rangedImmune && isMissileAttacker(unitA) && !unitB.rangedImmuneExcept.includes(unitA.id));

    // Bốn nhánh kết luận: (1) có bên miễn nhiễm tầm xa; (2) cả hai không có kỹ năng; (3) chỉ một bên có kỹ năng; (4) cả hai có kỹ năng.
    if (korilImmuneVsB || korilImmuneVsA) {
        const opp = korilImmuneVsB ? unitB : unitA;
        const imm = korilImmuneVsB ? unitA : unitB;
        const oppHasSkill = korilImmuneVsB ? hasSkillB : hasSkillA;
        const korilTakesSkill = korilImmuneVsB ? skillBToAPercent : skillAToBPercent;
        const oppTakesKoril = korilImmuneVsB ? dmgAToBPercent : dmgBToAPercent;

        if (oppHasSkill) {
            conclusionHtml = currentLang === 'vi' ?
                `<strong>${imm.nameH}</strong> miễn nhiễm với đòn đánh xa của ${opp.nameH} (nhận <strong class="hl">0%</strong> so với <strong class="hl">${oppTakesKoril}%</strong>) nhờ nội tại, nhưng vẫn nhận <strong class="hl">${korilTakesSkill}%</strong> sát thương từ kỹ năng của ${opp.nameH}.` :
                `<strong>${imm.nameH}</strong> is immune to ${opp.nameH}'s ranged attacks (takes <strong class="hl">0%</strong> vs <strong class="hl">${oppTakesKoril}%</strong>) due to its innate ability, but still takes <strong class="hl">${korilTakesSkill}%</strong> damage from ${opp.nameH}'s skill.`;
        } else {
            conclusionHtml = currentLang === 'vi' ?
                `<strong>${imm.nameH}</strong> miễn nhiễm với đòn đánh xa của ${opp.nameH} (nhận <strong class="hl">0%</strong> so với <strong class="hl">${oppTakesKoril}%</strong>) nhờ nội tại.` :
                `<strong>${imm.nameH}</strong> is immune to ${opp.nameH}'s ranged attacks (takes <strong class="hl">0%</strong> vs <strong class="hl">${oppTakesKoril}%</strong>) due to its innate ability.`;
        }
    } else if (!hasSkillA && !hasSkillB) {
        if (primEqual) {
            conclusionHtml = currentLang === 'vi' ?
                `Hai đơn vị kháng sát thương ngang bằng (cùng nhận <strong class="hl">${xTakesPrim}%</strong>).` :
                `Both units have equal damage resistance (both take <strong class="hl">${xTakesPrim}%</strong>).`;
        } else {
            conclusionHtml = currentLang === 'vi' ?
                `<strong>${X.nameH}</strong> kháng sát thương tốt hơn (nhận <strong class="hl">${xTakesPrim}%</strong> so với <strong class="hl">${yTakesPrim}%</strong>).` :
                `<strong>${X.nameH}</strong> has better damage resistance (takes <strong class="hl">${xTakesPrim}%</strong> vs <strong class="hl">${yTakesPrim}%</strong>).`;
        }
    } else if ((hasSkillA && !hasSkillB) || (!hasSkillA && hasSkillB)) {
        const primStatusVi = primEqual
            ? `kháng ngang bằng với ${yAttackTerm} (cùng nhận <span class="hl">${xTakesPrim}%</span>)`
            : `kháng tốt hơn với ${yAttackTerm} (<span class="hl">${xTakesPrim}%</span> so với <span class="hl">${yTakesPrim}%</span>)`;
        const primStatusEn = primEqual
            ? `has equal resistance against the ${yAttackTerm} (both take <span class="hl">${xTakesPrim}%</span>)`
            : `has better resistance against the ${yAttackTerm} (<span class="hl">${xTakesPrim}%</span> vs <span class="hl">${yTakesPrim}%</span>)`;

        if (yHasSkill) {
            conclusionHtml = currentLang === 'vi' ?
                `<strong>${X.nameH}</strong> ${primStatusVi}, nhưng nhận <strong class="hl">${xTakesSkill}%</strong> sát thương từ kỹ năng của ${Y.nameH}.` :
                `<strong>${X.nameH}</strong> ${primStatusEn}, but takes <strong class="hl">${xTakesSkill}%</strong> damage from ${Y.nameH}'s skill.`;
        } else {
            conclusionHtml = currentLang === 'vi' ?
                `<strong>${X.nameH}</strong> ${primStatusVi}, đồng thời còn có thêm kỹ năng gây <strong class="hl">${yTakesSkill}%</strong> sát thương lên ${Y.nameH}.` :
                `<strong>${X.nameH}</strong> ${primStatusEn}, while also having a skill that deals <strong class="hl">${yTakesSkill}%</strong> damage to ${Y.nameH}.`;
        }
    } else {
        const primPartVi = primEqual
            ? `<strong>${X.nameH}</strong> kháng ngang bằng với ${yAttackTerm} (cùng nhận <span class="hl">${xTakesPrim}%</span>)`
            : `<strong>${X.nameH}</strong> kháng tốt hơn với ${yAttackTerm} (<span class="hl">${xTakesPrim}%</span> so với <span class="hl">${yTakesPrim}%</span>)`;
        const primPartEn = primEqual
            ? `<strong>${X.nameH}</strong> has equal resistance against the ${yAttackTerm} (both take <span class="hl">${xTakesPrim}%</span>)`
            : `<strong>${X.nameH}</strong> has better resistance against the ${yAttackTerm} (<span class="hl">${xTakesPrim}%</span> vs <span class="hl">${yTakesPrim}%</span>)`;

        let skillPartVi = '';
        let skillPartEn = '';
        if (sameVal(xMultSkill, yMultSkill)) {
            skillPartVi = `đồng thời kháng ngang bằng với kỹ năng của ${Y.nameH} (cùng nhận <strong class="hl">${xTakesSkill}%</strong>).`;
            skillPartEn = `and has equal resistance against ${Y.nameH}'s skill (both take <strong class="hl">${xTakesSkill}%</strong>).`;
        } else if (xMultSkill < yMultSkill) {
            // đòn chính ngang nhau thì kỹ năng là yếu tố phân thắng bại ("nhưng"); nếu đòn chính đã tốt hơn thì chỉ là điểm cộng thêm
            skillPartVi = `${primEqual ? 'nhưng' : 'đồng thời cũng'} kháng tốt hơn với kỹ năng của ${Y.nameH} (nhận <strong class="hl">${xTakesSkill}%</strong> so với <strong class="hl">${yTakesSkill}%</strong>).`;
            skillPartEn = `${primEqual ? 'but' : 'and also'} has better resistance against ${Y.nameH}'s skill (takes <strong class="hl">${xTakesSkill}%</strong> vs <strong class="hl">${yTakesSkill}%</strong>).`;
        } else {
            skillPartVi = `nhưng kháng kém hơn với kỹ năng của ${Y.nameH} (nhận <strong class="hl">${xTakesSkill}%</strong> so với <strong class="hl">${yTakesSkill}%</strong>).`;
            skillPartEn = `but has worse resistance against ${Y.nameH}'s skill (takes <strong class="hl">${xTakesSkill}%</strong> vs <strong class="hl">${yTakesSkill}%</strong>).`;
        }

        conclusionHtml = currentLang === 'vi' ?
            `${primPartVi}, ${skillPartVi}` :
            `${primPartEn}, ${skillPartEn}`;
    }

    // Lớp viền thẻ: winner / loser / tie.
    let cardAClass = winner === 'A' ? 'winner' : winner === 'B' ? 'loser' : 'tie';
    let cardBClass = winner === 'B' ? 'winner' : winner === 'A' ? 'loser' : 'tie';

    const unitAAtkMode = isMissileAttacker(unitA) ? t.missile : t.melee;
    const unitBAtkMode = isMissileAttacker(unitB) ? t.missile : t.melee;
    const unitADmgName = t[dmgAToBType] || dmgAToBType;
    const unitBDmgName = t[dmgBToAType] || dmgBToAType;

    let html = `
        <div class="comparison-grid">
            <!-- UNIT A CARD -->
            <div class="unit-card-comp ${cardAClass}">
                <div class="target-header">
                    <div>
                        ${unitIconHtml(unitA.id)}<span class="target-name">${unitA.nameH}</span>
                        <span class="clan-badge clan-${unitA.clan}">${getClanBadgeText(unitA.clan)}</span>
                    </div>
                </div>
                <div style="margin-bottom: 15px; font-size: 0.9em;">
                    • ${t.primaryAttack} <strong class="hl" style="text-transform: capitalize;">${unitADmgName}</strong> (<strong>${unitAAtkMode}</strong>)${unitA.skillDamageType ? `<br>• ${L('Skill', 'Kỹ năng')}: <strong class="hl" style="text-transform: capitalize;">${skillADmgName}</strong>` : ''}
                </div>

                <div style="margin-bottom: 5px; font-size: 0.85em; font-weight: bold; color: var(--accent-color); display: flex; align-items: center;">${t.armorMultTitle} <span class="info-btn" tabindex="0">i<span class="info-tooltip">${armorLegendHtml(t)}</span></span></div>
                <table class="stats-table" style="margin-bottom: 15px;">
                    <tr>
                        <th>${L('Cutting', 'Cắt')}</th>
                        <th>${L('Blunt', 'Cùn')}</th>
                        <th>${L('Piercing', 'Xuyên')}</th>
                        <th>${L('Explosive', 'Nổ')}</th>
                        <th>${L('Magical', 'Phép')}</th>
                        ${hasFireSupport ? `<th>${L('Fire', 'Lửa')}</th>` : ''}
                    </tr>
                    <tr>
                        <td class="${unitA.armor.cutting > 1 ? 'weakness' : unitA.armor.cutting < 1 ? 'resistance' : 'neutral'}">${(unitA.armor.cutting * 100).toFixed(0)}%</td>
                        <td class="${unitA.armor.blunt > 1 ? 'weakness' : unitA.armor.blunt < 1 ? 'resistance' : 'neutral'}">${(unitA.armor.blunt * 100).toFixed(0)}%</td>
                        <td class="${unitA.armor.piercing > 1 ? 'weakness' : unitA.armor.piercing < 1 ? 'resistance' : 'neutral'}">${(unitA.armor.piercing * 100).toFixed(0)}%</td>
                        <td class="${unitA.armor.explosive > 1 ? 'weakness' : unitA.armor.explosive < 1 ? 'resistance' : 'neutral'}">${(unitA.armor.explosive * 100).toFixed(0)}%</td>
                        <td class="${unitA.armor.magical > 1 ? 'weakness' : unitA.armor.magical < 1 ? 'resistance' : 'neutral'}">${(unitA.armor.magical * 100).toFixed(0)}%</td>
                        ${hasFireSupport ? `<td class="${(unitA.armor.fire ?? 1) > 1 ? 'weakness' : (unitA.armor.fire ?? 1) < 1 ? 'resistance' : 'neutral'}">${((unitA.armor.fire ?? 1) * 100).toFixed(0)}%</td>` : ''}
                    </tr>
                </table>

                <div style="display: flex; flex-direction: column; gap: 6px; align-items: flex-start;">
                    <div class="advantage-box ${winner === 'A' ? 'adv-strong' : winner === 'B' ? 'adv-weak' : 'adv-equal'}">
                        💥 ${currentLang === 'vi' ? `${getAttackTerm(unitA, true)} lên ${unitB.nameH}: ${dmgAToBPercent}% (${unitADmgName.toLowerCase()})` : `${getAttackTerm(unitA, true)} to ${unitB.nameH}: ${dmgAToBPercent}% (${unitADmgName.toLowerCase()})`}
                    </div>
                    ${hasSkillA ? `
                    <div class="advantage-box-skill">
                        ⚡ ${currentLang === 'vi' ? `Kỹ năng lên ${unitB.nameH}: ${skillAToBPercent}% (${skillADmgName.toLowerCase()})` : `Skill to ${unitB.nameH}: ${skillAToBPercent}% (${skillADmgName.toLowerCase()})`}
                    </div>` : (skillAMeleeBlocked ? `
                    <div class="advantage-box" style="opacity: 0.75; border: 1px dashed var(--amber); color: var(--amber);">
                        ⚠️ ${currentLang === 'vi' ? `Kỹ năng (${skillADmgName.toLowerCase()}) chỉ kích hoạt khi cận chiến` : `Skill (${skillADmgName.toLowerCase()}) only triggers in melee`}
                    </div>` : '')}
                </div>
            </div>

            <!-- UNIT B CARD -->
            <div class="unit-card-comp ${cardBClass}">
                <div class="target-header">
                    <div>
                        ${unitIconHtml(unitB.id)}<span class="target-name">${unitB.nameH}</span>
                        <span class="clan-badge clan-${unitB.clan}">${getClanBadgeText(unitB.clan)}</span>
                    </div>
                </div>
                <div style="margin-bottom: 15px; font-size: 0.9em;">
                    • ${t.primaryAttack} <strong class="hl" style="text-transform: capitalize;">${unitBDmgName}</strong> (<strong>${unitBAtkMode}</strong>)${unitB.skillDamageType ? `<br>• ${L('Skill', 'Kỹ năng')}: <strong class="hl" style="text-transform: capitalize;">${skillBDmgName}</strong>` : ''}
                </div>

                <div style="margin-bottom: 5px; font-size: 0.85em; font-weight: bold; color: var(--accent-color); display: flex; align-items: center;">${t.armorMultTitle} <span class="info-btn" tabindex="0">i<span class="info-tooltip">${armorLegendHtml(t)}</span></span></div>
                <table class="stats-table" style="margin-bottom: 15px;">
                    <tr>
                        <th>${L('Cutting', 'Cắt')}</th>
                        <th>${L('Blunt', 'Cùn')}</th>
                        <th>${L('Piercing', 'Xuyên')}</th>
                        <th>${L('Explosive', 'Nổ')}</th>
                        <th>${L('Magical', 'Phép')}</th>
                        ${hasFireSupport ? `<th>${L('Fire', 'Lửa')}</th>` : ''}
                    </tr>
                    <tr>
                        <td class="${unitB.armor.cutting > 1 ? 'weakness' : unitB.armor.cutting < 1 ? 'resistance' : 'neutral'}">${(unitB.armor.cutting * 100).toFixed(0)}%</td>
                        <td class="${unitB.armor.blunt > 1 ? 'weakness' : unitB.armor.blunt < 1 ? 'resistance' : 'neutral'}">${(unitB.armor.blunt * 100).toFixed(0)}%</td>
                        <td class="${unitB.armor.piercing > 1 ? 'weakness' : unitB.armor.piercing < 1 ? 'resistance' : 'neutral'}">${(unitB.armor.piercing * 100).toFixed(0)}%</td>
                        <td class="${unitB.armor.explosive > 1 ? 'weakness' : unitB.armor.explosive < 1 ? 'resistance' : 'neutral'}">${(unitB.armor.explosive * 100).toFixed(0)}%</td>
                        <td class="${unitB.armor.magical > 1 ? 'weakness' : unitB.armor.magical < 1 ? 'resistance' : 'neutral'}">${(unitB.armor.magical * 100).toFixed(0)}%</td>
                        ${hasFireSupport ? `<td class="${(unitB.armor.fire ?? 1) > 1 ? 'weakness' : (unitB.armor.fire ?? 1) < 1 ? 'resistance' : 'neutral'}">${((unitB.armor.fire ?? 1) * 100).toFixed(0)}%</td>` : ''}
                    </tr>
                </table>

                <div style="display: flex; flex-direction: column; gap: 6px; align-items: flex-start;">
                    <div class="advantage-box ${winner === 'B' ? 'adv-strong' : winner === 'A' ? 'adv-weak' : 'adv-equal'}">
                        💥 ${currentLang === 'vi' ? `${getAttackTerm(unitB, true)} lên ${unitA.nameH}: ${dmgBToAPercent}% (${unitBDmgName.toLowerCase()})` : `${getAttackTerm(unitB, true)} to ${unitA.nameH}: ${dmgBToAPercent}% (${unitBDmgName.toLowerCase()})`}
                    </div>
                    ${hasSkillB ? `
                    <div class="advantage-box-skill">
                        ⚡ ${currentLang === 'vi' ? `Kỹ năng lên ${unitA.nameH}: ${skillBToAPercent}% (${skillBDmgName.toLowerCase()})` : `Skill to ${unitA.nameH}: ${skillBToAPercent}% (${skillBDmgName.toLowerCase()})`}
                    </div>` : (skillBMeleeBlocked ? `
                    <div class="advantage-box" style="opacity: 0.75; border: 1px dashed var(--amber); color: var(--amber);">
                        ⚠️ ${currentLang === 'vi' ? `Kỹ năng (${skillBDmgName.toLowerCase()}) chỉ kích hoạt khi cận chiến` : `Skill (${skillBDmgName.toLowerCase()}) only triggers in melee`}
                    </div>` : '')}
                </div>
            </div>
        </div>

        <!-- VERDICT BANNER -->
        <div class="verdict-banner">
            <div class="verdict-title" id="verdictTitleElem">${escHtml(verdictTitleText)}</div>
            ${(hasSkillA || hasSkillB) ? `<div class="verdict-basis" style="font-size: 0.8em; opacity: 0.8; margin: 2px 0 6px;">${t.verdictBasisNote}</div>` : ''}
            <div class="verdict-detail">
                ${conclusionHtml}
            </div>
        </div>
    `;

    // Nếu nội dung không đổi (vd bấm Reset khi đang ở mặc định) thì giữ nguyên DOM, không dựng lại
    if (compareOutput.dataset.sig === html && compareOutput.firstChild) return;
    compareOutput.dataset.sig = html;
    compareOutput.innerHTML = html;
}
