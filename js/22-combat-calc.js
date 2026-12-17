// ======================================================================
// MODULE: combat-calc — Tính toán sát thương
// Hệ số sát thương, đòn khắc chế hai chiều, thuật ngữ đòn đánh.
// Phụ thuộc: unit-model
// ======================================================================

// Đơn vị có đòn đánh tầm xa?
function isMissileAttacker(attacker) {
    return attacker.missile !== '-' && !attacker.meleePrimary;
}

// Hệ số sát thương attacker gây lên target: giáp của target ứng với loại sát thương chính (hoặc kỹ năng nếu useSkill).
// Giáp thiếu/NaN tạm tính 100%; trả 0 khi target miễn nhiễm tầm xa hoặc kỹ năng chỉ cận chiến không đánh trúng đơn vị tầm xa.
function getDamageMultiplier(attacker, target, useSkill = false) {
    const dmgType = (useSkill && attacker.skillDamageType) ? attacker.skillDamageType : attacker.damageType;
    // Không dùng '|| 1.0' (sẽ biến giáp = 0 thành 100%); chỉ coi thiếu/NaN là 100%
    const rawArmor = target.armor[dmgType];
    const mult = Number.isFinite(rawArmor) ? rawArmor : 1.0;
    if (target.rangedImmune && !useSkill) {
        if (!target.rangedImmuneExcept.includes(attacker.id) && isMissileAttacker(attacker)) {
            return 0.0;
        }
    }
    if (attacker.skillMeleeOnly && useSkill && isMissileAttacker(target)) {
        return 0.0;
    }
    return mult;
}

// Các đòn mà targetUnit đánh trả attacker (đòn chính + kỹ năng nếu có) kèm hệ số sát thương lên attacker.
function getIncomingThreats(targetUnit, attacker) {
    const primaryDmgType = targetUnit.damageType;
    const primaryMult = primaryDmgType ? getDamageMultiplier(targetUnit, attacker, false) : 1.0;

    let threats = [{
        mult: primaryMult,
        dmgType: primaryDmgType,
        isSkill: false
    }];

    if (targetUnit.skillDamageType) {
        const skillMult = getDamageMultiplier(targetUnit, attacker, true);
        threats.push({
            mult: skillMult,
            dmgType: targetUnit.skillDamageType,
            isSkill: true
        });
    }

    threats.sort((a, b) => b.mult - a.mult);
    return threats;
}

// Cache danh sách đòn khắc chế thô theo (bộ dữ liệu + đơn vị mục tiêu + kiểu đánh).
// Giúp đổi thứ tự sắp xếp hoặc đổi tộc hiển thị không phải tính lại.
let twoWayCountersCache = new Map();

// Với một đơn vị mục tiêu, đánh giá mọi đơn vị khác (trừ healer) theo cả hai chiều: sát thương attacker gây ra (dmgDealt) và sát thương mục tiêu đánh trả (dmgReceived); netScore = dmgDealt - dmgReceived.
// Mỗi attacker cho tối đa 2 mục: đòn đánh chính và kỹ năng. Trả về mảng { title, desc, items, class } của các Tier còn hiển thị (T1: gây >= 125% và netScore >= 0; T2: từ 100% đến dưới 125% và netScore >= 0; T3: gây >= 100% nhưng netScore < 0).
function getTwoWayCountersForUnit(targetUnit) {
    const attackTypeFilter = msGet('stickyCounterTypeSelect'); // [] = tất cả kiểu đánh
    const cacheKey = activeDatasetKey + '|' + targetUnit.id + '|' + attackTypeFilter.join(',');

    // Bước 1: đánh giá thô mọi attacker; kết quả được cache theo (bộ dữ liệu + mục tiêu + kiểu đánh).
    let evaluated = twoWayCountersCache.get(cacheKey);
    if (!evaluated) {
        evaluated = [];
        UNITS.forEach(attacker => {
            if (attacker.id === targetUnit.id) return;
            if (attacker.healer) return;

            // Sát thương mục tiêu đánh trả attacker (đòn gây nhiều nhất đứng đầu mảng).
            const incomingList = getIncomingThreats(targetUnit, attacker);
            const worstIncoming = incomingList[0];
            const dmgReceivedMult = worstIncoming.mult;

            // Đòn đánh chính: chỉ tính nếu qua ô lọc kiểu đánh (cận chiến / tầm xa).
            const includeStandard =
                attackTypeFilter.length === 0 ||
                (attackTypeFilter.includes('MELEE') && !isMissileAttacker(attacker)) ||
                (attackTypeFilter.includes('MISSILE') && isMissileAttacker(attacker));

            if (includeStandard) {
                const dmgDealtMult = getDamageMultiplier(attacker, targetUnit, false);
                evaluated.push({
                    attacker: attacker,
                    attackMode: isMissileAttacker(attacker) ? 'MISSILE' : 'MELEE',
                    effectiveDmgType: attacker.damageType,
                    dmgDealt: dmgDealtMult,
                    dmgReceived: dmgReceivedMult,
                    incomingThreats: incomingList,
                    netScore: dmgDealtMult - dmgReceivedMult
                });
            }

            // Kỹ năng: thêm một mục riêng (bỏ qua nếu kỹ năng chỉ cận chiến mà mục tiêu là đơn vị tầm xa).
            if (attacker.skillDamageType && (attackTypeFilter.length === 0 || attackTypeFilter.includes('SKILL'))) {
                const skillDealtMult = getDamageMultiplier(attacker, targetUnit, true);
                if (attacker.skillMeleeOnly && isMissileAttacker(targetUnit)) {
                    return;
                }
                evaluated.push({
                    attacker: attacker,
                    attackMode: 'SKILL',
                    effectiveDmgType: attacker.skillDamageType,
                    dmgDealt: skillDealtMult,
                    dmgReceived: dmgReceivedMult,
                    incomingThreats: incomingList,
                    netScore: skillDealtMult - dmgReceivedMult
                });
            }
        });
        twoWayCountersCache.set(cacheKey, evaluated);
    }

    // Bước 2: sắp xếp. 'damage' = sát thương gây ra trước; 'defense' = sát thương nhận vào trước. Sau đó đến kỹ năng đánh trả, rồi tên.
    const sortCounterItems = (a, b) => {
        const primA = (a.incomingThreats.find(th => !th.isSkill) || a.incomingThreats[0]).mult;
        const primB = (b.incomingThreats.find(th => !th.isSkill) || b.incomingThreats[0]).mult;
        const skillThA = a.incomingThreats.find(th => th.isSkill);
        const skillThB = b.incomingThreats.find(th => th.isSkill);
        const skillA = skillThA ? skillThA.mult : -1;
        const skillB = skillThB ? skillThB.mult : -1;

        if (lookupSortPriority === 'damage') {
            if (b.dmgDealt !== a.dmgDealt) {
                return b.dmgDealt - a.dmgDealt;
            }
            if (primA !== primB) {
                return primA - primB;
            }
            if (skillA !== skillB) {
                return skillA - skillB;
            }
            return a.attacker.name.localeCompare(b.attacker.name);
        } else {
            if (primA !== primB) {
                return primA - primB;
            }
            if (skillA !== skillB) {
                return skillA - skillB;
            }
            if (b.dmgDealt !== a.dmgDealt) {
                return b.dmgDealt - a.dmgDealt;
            }
            return a.attacker.name.localeCompare(b.attacker.name);
        }
    };

    // Bước 3: phân Tier theo sát thương gây ra và điểm chênh lệch (netScore).
    const tier1 = evaluated.filter(x => x.dmgDealt >= 1.25 && x.netScore >= 0.0);
    tier1.sort(sortCounterItems);

    // Tier 2 = gây từ 100% đến dưới 125% (mọi cặp gây 101-124% đều rơi vào tầng này)
    const tier2 = evaluated.filter(x => x.dmgDealt >= 1.0 && x.dmgDealt < 1.25 && x.netScore >= 0.0);
    tier2.sort(sortCounterItems);

    const tier3 = evaluated.filter(x => x.dmgDealt >= 1.0 && x.netScore < 0.0);
    tier3.sort(sortCounterItems);

    const displayClans = msGet('stickyDisplayClanSelect'); // [] = tất cả các tộc
    // Bước 4: chỉ giữ Tier được chọn ở ô Tier và còn ít nhất một đơn vị thuộc tộc đang hiển thị.
    const hasVisibleItems = (arr) => displayClans.length === 0 ? arr.length > 0 : arr.some(x => displayClans.includes(x.attacker.clan));

    const tierSel = msGet('stickyTierSelect'); // [] = tất cả Tier
    const tierOn = n => tierSel.length === 0 || tierSel.includes(String(n));
    const resultTiers = [];
    const t = TRANSLATIONS[currentLang];
    if (tierOn(1) && hasVisibleItems(tier1)) resultTiers.push({ title: t.tier1Title, desc: t.tier1Desc, items: tier1, class: 'tier-1' });
    if (tierOn(2) && hasVisibleItems(tier2)) resultTiers.push({ title: t.tier2Title, desc: t.tier2Desc, items: tier2, class: 'tier-2' });
    if (tierOn(3) && hasVisibleItems(tier3)) resultTiers.push({ title: t.tier3Title, desc: t.tier3Desc, items: tier3, class: 'tier-3' });

    return resultTiers;
}

// Tên gọi đòn đánh của đơn vị trong lời giải thích, theo ngôn ngữ: "đòn đánh chính" nếu đơn vị có cả cận chiến lẫn tầm xa hoặc cận chiến là đòn chính, ngược lại "đòn đánh thường" (capitalized = viết hoa chữ đầu).
function getAttackTerm(unit, capitalized = false) {
    const hasBoth = unit.melee !== '-' && unit.missile !== '-';
    const isException = unit.meleePrimary;
    let term = '';
    if (hasBoth || isException) {
        term = L('primary attack', 'đòn đánh chính');
    } else {
        term = L('basic attack', 'đòn đánh thường');
    }
    if (capitalized) {
        return term.charAt(0).toUpperCase() + term.slice(1);
    }
    return term;
}

// Đơn vị coi là cận chiến (không có tầm xa hoặc cận chiến là đòn chính)?
function unitIsMelee(u) {
    return u.missile === '-' || u.meleePrimary;
}

// Tên gọi đòn đánh của đối thủ trong kết luận 1v1: đối thủ cận chiến -> "đòn đánh thường", đối thủ tầm xa -> "đòn đánh chính" (lang: 'vi'|'en').
function getOpponentAttackTerm(opponent, lang = 'vi') {
    const isMelee = unitIsMelee(opponent);
    if (lang === 'vi') {
        return isMelee ? 'đòn đánh thường' : 'đòn đánh chính';
    } else {
        return isMelee ? 'basic attack' : 'primary attack';
    }
}
