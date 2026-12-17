// ======================================================================
// MODULE: brx-units — Engine: dựng đơn vị
// Chuyển database game + file quy tắc thành mảng UNITS và so sánh hai mảng UNITS.
// ======================================================================
(function () {
    const { M, BiError, num, flag, round2 } = BRX;

    const WEAPON_DMG = { 0: 'Blunt', 1: 'Cutting', 2: 'Explosive', 3: 'Fire', 4: 'Magical', 5: 'Piercing' };
    const DIRECT = [['BluntDamage', 'Blunt'], ['PiercingDamage', 'Piercing'], ['CuttingDamage', 'Cutting'], ['ExplosiveDamage', 'Explosive'], ['MagicalDamage', 'Magical'], ['FireDamage', 'Fire']];
    const SKILL_TYPES = ['Blunt', 'Cutting', 'Piercing', 'Explosive', 'Magical', 'Fire'];
    const CLAN_LIST = ['Dragon', 'Serpent', 'Lotus', 'Wolf'];

    // Dựng mảng đơn vị từ database + file quy tắc (UnitMap...): đọc các sheet cần thiết, suy loại sát thương từng ability (kể cả qua SetWeapon/MagicObject), xác định kỹ năng theo SkillSource/SkillOverride, áp AutoSkipSamePrimary / TriggerRules / ForceActive.
    // Trả { units, warnings, review, inactiveList, skippedList }: review = kỹ năng gây sát thương chưa được chọn/bỏ qua; inactiveList = kỹ năng không đạt điều kiện kích hoạt; skippedList = kỹ năng bị bỏ vì trùng đòn đánh chính.
    async function buildUnits(db, rulesWb) {
        const warnings = [];
        // Kiểm tra sheet bắt buộc của database và sheet UnitMap của file quy tắc.
        const need = ['Data_Units', 'Data_BattleGear', 'Data_Abilities', 'Data_MagicObjects', 'Data_Weapons'];
        const miss = need.filter(n => !db.sheetNames.includes(n));
        if (miss.length) throw new BiError('The database file is missing sheet(s): ' + miss.join(', '), 'File database thiếu sheet: ' + miss.join(', '));
        if (!rulesWb.sheetNames.includes('UnitMap')) throw new BiError('The rules file is missing sheet "UnitMap".', 'File quy tắc thiếu sheet "UnitMap".');

        // Lập chỉ mục bảng theo cột Type để tra cứu theo mã.
        const byType = rows => { const m = {}; rows.forEach(r => { m[r.Type] = r; }); return m; };
        const gUnits = byType(await db.table('Data_Units'));
        const unitValues = Object.values(gUnits);
        const hasFireCol = unitValues.length > 0 && Object.prototype.hasOwnProperty.call(unitValues[0], 'AMFire');
        let warnedMissingFireCol = false;
        const gGear = byType(await db.table('Data_BattleGear'));
        const gAbil = byType(await db.table('Data_Abilities'));
        const gMagic = byType(await db.table('Data_MagicObjects'));
        const gWeap = byType(await db.table('Data_Weapons'));
        // Nội tại (INN): database mới có sheet Data_UnitAndInnateAbilities; database cũ chỉ có cột Data_Units.InnateAbility (1 ability/đơn vị, -1 hoặc trống = không có)
        let gInnate;
        if (db.sheetNames.includes('Data_UnitAndInnateAbilities')) {
            gInnate = await db.table('Data_UnitAndInnateAbilities');
        } else {
            const unitRows = await db.table('Data_Units');
            if (!unitRows.length || !Object.prototype.hasOwnProperty.call(unitRows[0], 'InnateAbility')) {
                throw new BiError('The database file has neither sheet Data_UnitAndInnateAbilities nor column Data_Units.InnateAbility (cannot read innate abilities).', 'File database không có sheet Data_UnitAndInnateAbilities lẫn cột Data_Units.InnateAbility (không đọc được nội tại).');
            }
            gInnate = unitRows.filter(r => typeof r.InnateAbility === 'number' && r.InnateAbility >= 0).map(r => ({ UnitType: r.Type, AbilityType: r.InnateAbility }));
            warnings.push(M('Data_UnitAndInnateAbilities sheet not found; innate abilities (INN) are read from the Data_Units.InnateAbility column instead.', 'Không có sheet Data_UnitAndInnateAbilities, nội tại (INN) được đọc từ cột Data_Units.InnateAbility.'));
        }
        const abilByName = {};  // TÊN ability (viết hoa) -> mã
        const abilName = {};    // mã -> tên hiển thị (bỏ tiền tố ABILITYTYPE_)
        if (db.sheetNames.includes('Enum_AbilityType')) {
            (await db.table('Enum_AbilityType')).forEach(r => {
                abilByName[String(r.Description).toUpperCase()] = r.Code;
                abilName[r.Code] = String(r.Description).replace(/^ABILITYTYPE_/, '');
            });
        }

        // Loại sát thương của một vũ khí (qua DamageClass trong Data_Weapons); null nếu không có.
        const weaponDmg = wid => (wid != null && wid >= 0 && gWeap[wid]) ? (WEAPON_DMG[gWeap[wid].DamageClass] || null) : null;

        // Suy ra loại sát thương của 1 ability: trực tiếp -> SetWeapon -> MagicObject/CreateMagicAtTarget -> (Fire là phương án cuối)
        function abilityDmg(aid, depth, seen) {
            if (aid == null || aid < 0 || !gAbil[aid] || seen.has(aid) || depth > 4) return null;
            seen = new Set(seen); seen.add(aid);
            const a = gAbil[aid];
            let best = null, fire = null;
            DIRECT.forEach(([col, name]) => {
                const v = num(a[col], 0);
                if (!v) return;
                if (name === 'Fire') fire = 'Fire';
                else if (!best || v > best.v) best = { v, name };
            });
            if (best) return best.name;
            const w = weaponDmg(a.SetWeapon);
            if (w && w !== 'Fire') return w === 'Magic' ? 'Magical' : w;
            if (w === 'Fire') fire = 'Fire';
            const sub = [];
            if (num(a.MagicObject, -1) >= 0 && gMagic[a.MagicObject]) { sub.push(gMagic[a.MagicObject].Ability1, gMagic[a.MagicObject].Ability2); }
            if (num(a.CreateMagicAtTarget, -1) >= 0) sub.push(a.CreateMagicAtTarget);
            for (const s of sub) {
                const r = abilityDmg(s, depth + 1, seen);
                if (r && r !== 'Fire') return r;
                if (r === 'Fire') fire = 'Fire';
            }
            return fire;
        }
        const damageOf = aid => abilityDmg(aid, 0, new Set());

        // Chuyển tham chiếu ability (số hoặc tên ABILITYTYPE_...) thành mã; null nếu không nhận ra.
        const parseAbilityRef = tok => {
            tok = String(tok).trim();
            if (/^-?\d+$/.test(tok)) return parseInt(tok, 10);
            const c = abilByName[tok.toUpperCase()];
            return c === undefined ? null : c;
        };

        // Danh sách ability của một nguồn (BG1/BG2/BG3/BGD/INN/INN:x/AB:x); null nếu nguồn không hợp lệ
        function abilitiesOfToken(tk, g, ruleId) {
            const up = tk.toUpperCase();
            const out = [];
            if (/^BG[123]$/.test(up)) {
                const gid = g['BattleGear' + up[2]];
                if (gid != null && gid >= 0 && gGear[gid]) out.push(gGear[gid].AbilityType);
            } else if (up === 'BGD') {
                const gid = g.DefaultBattleGear;
                if (gid != null && gid >= 0 && gGear[gid]) out.push(gGear[gid].AbilityType);
            } else if (up === 'INN') {
                gInnate.filter(r => r.UnitType === g.Type).forEach(r => out.push(r.AbilityType));
            } else if (up.startsWith('INN:') || up.startsWith('AB:')) {
                const ref = parseAbilityRef(tk.slice(tk.indexOf(':') + 1));
                if (ref == null) { warnings.push(M(ruleId + ': cannot recognize ability "' + tk + '".', ruleId + ': không nhận ra ability "' + tk + '".')); return null; }
                out.push(ref);
            } else {
                warnings.push(M(ruleId + ': SkillSource "' + tk + '" is invalid (use BG1/BG2/BG3/BGD/INN/INN:x/AB:x).', ruleId + ': SkillSource "' + tk + '" không hợp lệ (dùng BG1/BG2/BG3/BGD/INN/INN:x/AB:x).'));
                return null;
            }
            return out;
        }

        // Xác định loại sát thương kỹ năng của đơn vị theo SkillSource / SkillOverride: trả { type, how, used }.
        function resolveSkill(rule, g) {
            const src = String(rule.SkillSource == null ? '' : rule.SkillSource).trim();
            if (!src) return { type: '-', how: '', used: [] };
            const toks = src.split(/[,;]/).map(s => s.trim()).filter(Boolean);
            const used = [];
            let result = null;
            for (const tk of toks) {
                const abilities = abilitiesOfToken(tk, g, rule.ToolId);
                if (!abilities) continue;
                abilities.forEach(a => used.push(a));
                if (result) continue;
                for (const aid of abilities) {
                    const r = damageOf(aid);
                    if (r) { result = { type: r, how: tk }; break; }
                }
            }
            if (result) { result.used = used; return result; }
            warnings.push(M(rule.ToolId + ': SkillSource "' + src + '" yields no damage type (skill left empty).', rule.ToolId + ': SkillSource "' + src + '" không cho ra loại sát thương nào (kỹ năng bị bỏ trống).'));
            return { type: '-', how: '', used };
        }

        // Cài đặt + danh sách kỹ năng đã xem xét và bỏ qua (sheet tùy chọn).
        const settings = {};
        if (rulesWb.sheetNames.includes('Settings')) {
            (await rulesWb.table('Settings')).forEach(r => { settings[String(r.Key).trim()] = r.Value; });
        }
        const autoSkipSamePrimary = settings.AutoSkipSamePrimary === undefined || settings.AutoSkipSamePrimary === null ? true : flag(settings.AutoSkipSamePrimary);
        const ignoreSet = new Set();
        if (rulesWb.sheetNames.includes('SkillIgnore')) {
            (await rulesWb.table('SkillIgnore')).forEach(r => {
                const ref = parseAbilityRef(r.Ability);
                if (ref == null) warnings.push(M('SkillIgnore: cannot recognize ability "' + r.Ability + '" (ToolId ' + r.ToolId + ').', 'SkillIgnore: không nhận ra ability "' + r.Ability + '" (ToolId ' + r.ToolId + ').'));
                else ignoreSet.add(String(r.ToolId).trim() + '|' + ref);
            });
        }
        // Điều kiện kích hoạt theo ApplicationOfEffect (sheet TriggerRules): ability không đạt điều kiện = không hoạt động.
        const trigName = {}, trigCode = {};
        if (db.sheetNames.includes('Enum_AbilityTriggers')) {
            (await db.table('Enum_AbilityTriggers')).forEach(r => {
                const nm = String(r.Description).replace(/^ABILITYTRIGGER_/, '');
                trigName[r.Code] = nm; trigCode[nm.toUpperCase()] = r.Code;
            });
        }
        const trigRules = {};
        if (rulesWb.sheetNames.includes('TriggerRules')) {
            (await rulesWb.table('TriggerRules')).forEach(r => {
                const key = String(r.Trigger == null ? '' : r.Trigger).trim();
                let code = /^-?\d+$/.test(key) ? parseInt(key, 10) : trigCode[key.replace(/^ABILITYTRIGGER_/i, '').toUpperCase()];
                const op = String(r.Operator == null ? '' : r.Operator).trim();
                if (code === undefined || !r.Column || !['!=', '==', '=', '>', '>=', '<', '<='].includes(op) || typeof r.Value !== 'number') {
                    warnings.push(M('TriggerRules: invalid row (' + key + ' / ' + r.Column + ' / ' + op + ' / ' + r.Value + ').', 'TriggerRules: dòng không hợp lệ (' + key + ' / ' + r.Column + ' / ' + op + ' / ' + r.Value + ').'));
                    return;
                }
                (trigRules[code] = trigRules[code] || []).push({ col: String(r.Column).trim(), op, val: r.Value });
            });
        }
        // So sánh giá trị theo toán tử của TriggerRules.
        const cmp = (v, op, x) => (op === '!=' ? v !== x : op === '==' || op === '=' ? v === x : op === '>' ? v > x : op === '>=' ? v >= x : op === '<' ? v < x : v <= x);
        // Ngoại lệ: kỹ năng kích hoạt bằng cơ chế gắn cứng ngoài database (vd hoạt ảnh chết) -> luôn coi là hoạt động (sheet ForceActive).
        const forceSet = new Set();
        if (rulesWb.sheetNames.includes('ForceActive')) {
            (await rulesWb.table('ForceActive')).forEach(r => {
                const ref = parseAbilityRef(r.Ability);
                if (ref == null) warnings.push(M('ForceActive: cannot recognize ability "' + r.Ability + '" (ToolId ' + r.ToolId + ').', 'ForceActive: không nhận ra ability "' + r.Ability + '" (ToolId ' + r.ToolId + ').'));
                else forceSet.add(String(r.ToolId).trim() + '|' + ref);
            });
        }
        // Lý do một ability không kích hoạt được (theo TriggerRules); null nếu đang hoạt động hoặc bị ForceActive.
        function inactiveReason(aid, toolId) {
            const a = gAbil[aid];
            if (!a || forceSet.has(toolId + '|' + aid)) return null;
            const rs = trigRules[a.ApplicationOfEffect];
            if (!rs) return null;
            for (const r of rs) {
                const v = a[r.col];
                if (typeof v === 'number' && !cmp(v, r.op, r.val)) { const base = (trigName[a.ApplicationOfEffect] || a.ApplicationOfEffect) + ': ' + r.col + ' = ' + v; return M(base + ' (needs ' + r.op + ' ' + r.val + ')', base + ' (cần ' + r.op + ' ' + r.val + ')'); }
            }
            return null;
        }
        // Ba danh sách báo cáo cho bản xem trước: inactiveList (không đủ điều kiện kích hoạt), skippedList (trùng loại với đòn đánh chính), review (chưa được xem xét).
        const inactiveList = [], skippedList = [];
        const normDmg = t => (t === 'Magic' ? 'Magical' : t);
        const review = [];

        // Duyệt từng dòng UnitMap: bỏ dòng Include=0, ToolId sai/trùng, thiếu GameUnitType hoặc tộc không hợp lệ; rồi dựng đơn vị.
        const rules = await rulesWb.table('UnitMap');
        const units = [];
        const seenIds = new Set();
        for (const rule of rules) {
            const id = String(rule.ToolId).trim();
            const unitName = String(rule.ToolName || id).trim();
            if (rule.Include != null && rule.Include !== '' && !flag(rule.Include)) continue;
            // ToolId dùng làm khóa định danh và thuộc tính data-* -> chỉ nhận chữ, số, _ . -
            if (!/^[A-Za-z0-9_.\-]+$/.test(id)) { warnings.push(M('Invalid ToolId "' + id + '" (use only letters, digits, _ . -); row skipped.', 'ToolId "' + id + '" không hợp lệ (chỉ dùng chữ, số, _ . -); dòng bị bỏ qua.')); continue; }
            if (seenIds.has(id)) { warnings.push(M('Duplicate ToolId: ' + id + ' (the duplicate row is ignored).', 'ToolId trùng: ' + id + ' (dòng lặp bị bỏ qua).')); continue; }
            seenIds.add(id);
            const g = gUnits[rule.GameUnitType];
            if (!g) { warnings.push(M(id + ': GameUnitType ' + rule.GameUnitType + ' not found in Data_Units (skipped).', id + ': không có GameUnitType ' + rule.GameUnitType + ' trong Data_Units (bỏ qua).')); continue; }
            const clan = String(rule.ToolClan || '').trim();
            if (!CLAN_LIST.includes(clan)) { warnings.push(M(id + ': ToolClan "' + clan + '" is invalid (skipped).', id + ': ToolClan "' + clan + '" không hợp lệ (bỏ qua).')); continue; }

            // Vũ khí: cận chiến, và tầm xa (không có MissileWeapon mà PrimaryWeapon khác vũ khí cận chiến thì dùng PrimaryWeapon).
            const melee = weaponDmg(g.MeleeWeapon);
            let missileId = g.MissileWeapon;
            if ((missileId == null || missileId < 0) && g.PrimaryWeapon >= 0 && g.PrimaryWeapon !== g.MeleeWeapon && gWeap[g.PrimaryWeapon] && gWeap[g.PrimaryWeapon].Class !== 1) missileId = g.PrimaryWeapon;
            const missile = weaponDmg(missileId);
            [['melee', melee, g.MeleeWeapon], ['missile', missile, g.MissileWeapon]].forEach(([k, v, wid]) => {
                if (wid >= 0 && !v) warnings.push(M(id + ': ' + k + ' weapon #' + wid + ' not found in Data_Weapons.', id + ': vũ khí ' + k + ' #' + wid + ' không có trong Data_Weapons.'));
            });

            // Kỹ năng: SkillOverride (ép tay) được ưu tiên; không có thì suy ra từ SkillSource.
            let skill = '-', how = '';
            const ov = String(rule.SkillOverride == null ? '' : rule.SkillOverride).trim();
            if (ov) {
                const hit = SKILL_TYPES.find(t => t.toLowerCase() === ov.toLowerCase());
                if (hit) { skill = hit; how = 'override'; } else warnings.push(M(id + ': SkillOverride "' + ov + '" is invalid.', id + ': SkillOverride "' + ov + '" không hợp lệ.'));
            }
            let usedAbilities = [];
            if (skill === '-' && !how) { const r = resolveSkill(rule, g); skill = r.type; how = r.how; usedAbilities = r.used || []; }
            else if (String(rule.SkillSource || '').trim()) {
                String(rule.SkillSource).split(/[,;]/).map(x => x.trim()).filter(Boolean).forEach(tk => { const ab = abilitiesOfToken(tk, g, id); if (ab) usedAbilities = usedAbilities.concat(ab); });
            }

            // Loại sát thương của đòn đánh chính ('-' nếu không có): cận chiến nếu MeleePrimary, ngược lại ưu tiên tầm xa.
            const meleeN = melee || '-', missileN = missile || '-';
            const primaryAttack = flag(rule.MeleePrimary) ? meleeN : (missileN !== '-' ? missileN : meleeN);

            // Cảnh báo nếu kỹ năng đang dùng không đạt điều kiện kích hoạt (vẫn dùng do bạn chọn).
            usedAbilities.forEach(aid => {
                const why = inactiveReason(aid, id);
                if (why && damageOf(aid)) warnings.push(M(id + ': skill ' + (abilName[aid] || aid) + ' may not be active — ' + why.en + '. Still used because it is listed in SkillSource.', id + ': kỹ năng ' + (abilName[aid] || aid) + ' có thể không hoạt động — ' + why.vi + '. Vẫn được dùng vì nằm trong SkillSource.'));
            });

            // AutoSkipSamePrimary cũng áp dụng cho kỹ năng đã chọn trong SkillSource (so lại với đòn đánh chính của database hiện tại mỗi lần nạp).
            // Ngoại lệ: SkillOverride (người dùng ép tay). Kỹ năng bị bỏ được ghi vào skippedList để hiện trong bản xem trước.
            if (autoSkipSamePrimary && skill !== '-' && how !== 'override') {
                if (primaryAttack !== '-' && normDmg(skill) === normDmg(primaryAttack)) {
                    const aid = usedAbilities.find(a => { const ty = damageOf(a); return ty && normDmg(ty) === normDmg(skill); });
                    skippedList.push({ id, name: unitName, src: how, abilityId: aid === undefined ? '' : aid, abilityName: aid === undefined ? '-' : (abilName[aid] || ('#' + aid)), type: skill, reason: primaryAttack });
                    skill = '-';
                }
            }

            // Rà soát: kỹ năng gây sát thương có trong database nhưng chưa được chọn / chưa được bỏ qua.
            {
                const cand = [];
                ['BG1', 'BG2', 'BG3', 'BGD', 'INN'].forEach(sl => { (abilitiesOfToken(sl, g, id) || []).forEach(aid => cand.push({ src: sl, aid })); });
                const seenAb = new Set();
                cand.forEach(cd => {
                    if (seenAb.has(cd.aid)) return;
                    seenAb.add(cd.aid);
                    if (usedAbilities.includes(cd.aid) || ignoreSet.has(id + '|' + cd.aid)) return;
                    const ty = damageOf(cd.aid);
                    if (!ty) return;
                    const entry = { id, name: unitName, src: cand.filter(x => x.aid === cd.aid).map(x => x.src).join('/'), abilityId: cd.aid, abilityName: abilName[cd.aid] || ('#' + cd.aid), type: ty };
                    const why = inactiveReason(cd.aid, id);
                    if (why) { inactiveList.push(Object.assign({ reason: why }, entry)); return; }
                    if (autoSkipSamePrimary && primaryAttack !== '-' && normDmg(ty) === normDmg(primaryAttack)) { skippedList.push(Object.assign({ reason: primaryAttack }, entry)); return; }
                    review.push(entry);
                });
            }
        
            // Fire: cảnh báo (một lần) nếu có đơn vị dùng sát thương Fire mà database thiếu cột AMFire
            const usesFire = (melee === 'Fire' || missile === 'Fire' || skill === 'Fire');
            if (!hasFireCol && usesFire && !warnedMissingFireCol) {
                warnedMissingFireCol = true;
                warnings.push(M('Database is missing column AMFire: Fire damage is loaded, but Fire armor is not shown in tabs (treated as 100%).', 'File database thiếu cột AMFire: sát thương Fire vẫn được nạp, nhưng giao diện giữ nguyên 5 cột giáp (tạm tính kháng lửa 100%).'));
            }

            // Giáp thiếu / không phải số trong Data_Units -> cảnh báo song ngữ (giá trị tạm tính là 1 = 100%, không cảnh báo nếu không có đơn vị nào gây sát thương lửa)
            const armorCols = [['AMCutting', 'Cutting'], ['AMBlunt', 'Blunt'], ['AMPiercing', 'Piercing'], ['AMExplosive', 'Explosive'], ['AMMagical', 'Magical']];
            if (hasFireCol && usesFire) armorCols.push(['AMFire', 'Fire']);
            armorCols.forEach(([col, nm]) => {
                if (!(typeof g[col] === 'number' && isFinite(g[col]))) warnings.push(M(id + ': armor ' + col + ' (' + nm + ') is missing or not a number in Data_Units; treated as 100%.', id + ': giáp ' + col + ' (' + nm + ') bị thiếu hoặc không phải số trong Data_Units; tạm tính là 100%.'));
            });

            // Đối tượng đơn vị chuẩn; c/b/p/e/m (và f nếu có AMFire) = hệ số giáp Cutting/Blunt/Piercing/Explosive/Magical (và Fire).
            const unitObj = {
                id, name: unitName, clan,
                melee: meleeN,
                missile: missileN,
                c: round2(num(g.AMCutting, 1)), b: round2(num(g.AMBlunt, 1)), p: round2(num(g.AMPiercing, 1)),
                e: round2(num(g.AMExplosive, 1)), m: round2(num(g.AMMagical, 1)),
                skill,
                gameType: g.Type,
                meleePrimary: flag(rule.MeleePrimary),
                healer: flag(rule.Healer),
                rangedImmune: flag(rule.RangedImmune),
                rangedImmuneExcept: String(rule.RangedImmuneExcept == null ? '' : rule.RangedImmuneExcept).split(/[,;]/).map(s => s.trim()).filter(Boolean),
                skillMeleeOnly: flag(rule.SkillMeleeOnly)
            };
            if (hasFireCol) unitObj.f = round2(num(g.AMFire, 1));
            units.push(unitObj);
        }
        // Kiểm tra cuối: phải dựng được ít nhất 1 đơn vị; các ngoại lệ RangedImmuneExcept phải trỏ tới đơn vị tồn tại.
        if (!units.length) throw new BiError('No units could be built; please check the UnitMap sheet.', 'Không dựng được đơn vị nào, vui lòng kiểm tra sheet UnitMap.');
        units.forEach(u => u.rangedImmuneExcept.forEach(x => { if (!units.some(o => o.id === x)) warnings.push(M(u.id + ': RangedImmuneExcept "' + x + '" is not any ToolId.', u.id + ': RangedImmuneExcept "' + x + '" không phải ToolId nào.')); }));
        return { units, warnings, review, inactiveList, skippedList };
    }

    const DIFF_FIELDS = ['name', 'clan', 'melee', 'missile', 'c', 'b', 'p', 'e', 'm', 'f', 'skill'];
    // So sánh hai mảng UNITS: đơn vị thêm/bỏ/đổi (giáp, đòn đánh, kỹ năng) để hiện bảng thay đổi khi xem trước.
    function diffUnits(oldList, newList) {
        const o = {}; (oldList || []).forEach(u => { o[u.id] = u; });
        const n = {}; newList.forEach(u => { n[u.id] = u; });
        const changes = [], added = [], removed = [];
        newList.forEach(u => {
            if (!o[u.id]) { added.push(u); return; }
            DIFF_FIELDS.forEach(f => { if (o[u.id][f] !== u[f]) changes.push({ id: u.id, name: u.name, field: f, oldV: o[u.id][f], newV: u[f] }); });
        });
        (oldList || []).forEach(u => { if (!n[u.id]) removed.push(u); });
        return { changes, added, removed };
    }

    Object.assign(BRX, { buildUnits, diffUnits });
})();
