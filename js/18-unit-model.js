// ======================================================================
// MODULE: unit-model — Mô hình đơn vị
// Chuẩn hóa dữ liệu thô thành UNITS, cảnh báo giáp thiếu, nhãn tộc.
// Phụ thuộc: i18n, utils
// ======================================================================

// Danh sách đơn vị có giáp thiếu / không phải số trong bộ dữ liệu đang dùng.
let armorIssues = [];

// Tự động true nếu bộ dữ liệu đang dùng có chỉ số giáp lửa (trường f) và có đơn vị gây sát thương lửa.
let hasFireSupport = false;

// ----------------------------------------------------------------------
// Chuẩn hóa đơn vị
// ----------------------------------------------------------------------

// Quy tắc cũ (dành cho mảng RAW_UNITS chưa có cờ). Mảng UPDATE... mang cờ riêng lấy từ file quy tắc Excel.
const LEGACY_RULES = {
    meleePrimary: ['d_dragon_warrior', 'd_kabuki', 'd_samurai', 's_bandit'],
    healer: ['d_geisha', 's_fan_geisha'],
    rangedImmune: { l_koril: ['s_musketeer'] },
    skillMeleeOnly: ['l_leaf_disciple']
};

// Chuẩn hóa tên loại sát thương thô thành khóa chữ thường (piercing, cutting...); null nếu không có.
function normalizeDmgType(typeStr) {
    if (!typeStr || typeStr === '-') return null;
    const s = typeStr.toLowerCase();
    if (s.includes('pierc')) return 'piercing';
    if (s.includes('cut')) return 'cutting';
    if (s.includes('blunt')) return 'blunt';
    if (s.includes('exp')) return 'explosive';
    if (s.includes('mag')) return 'magical';
    if (s.includes('fire')) return 'fire';
    return null;
}

// Danh sách tên tộc theo thứ tự hiển thị.
const CLANS = ['Dragon', 'Serpent', 'Lotus', 'Wolf'];

// Chuyển mảng đơn vị thô của bộ dữ liệu thành đối tượng UNITS dùng trong ứng dụng (cờ, loại sát thương chính/kỹ năng, bảng giáp).
function buildUnits(list) {
  return list.map(u => {
    const hasFlags = Object.prototype.hasOwnProperty.call(u, 'meleePrimary');
    const meleePrimary = hasFlags ? !!u.meleePrimary : LEGACY_RULES.meleePrimary.includes(u.id);
    const healer = hasFlags ? !!u.healer : LEGACY_RULES.healer.includes(u.id);
    const rangedImmune = hasFlags ? !!u.rangedImmune : Object.prototype.hasOwnProperty.call(LEGACY_RULES.rangedImmune, u.id);
    const rangedImmuneExcept = hasFlags ? (u.rangedImmuneExcept || []) : (LEGACY_RULES.rangedImmune[u.id] || []);
    const skillMeleeOnly = hasFlags ? !!u.skillMeleeOnly : LEGACY_RULES.skillMeleeOnly.includes(u.id);

    const missileDmg = normalizeDmgType(u.missile);
    const meleeDmg = normalizeDmgType(u.melee);
    const skillDmg = normalizeDmgType(u.skill);
    const primaryDmg = meleePrimary ? meleeDmg : (missileDmg ? missileDmg : meleeDmg);

    return {
        id: u.id,
        name: u.name,
        nameH: escHtml(u.name), // tên đã thoát ký tự HTML, dùng cho mọi chỗ chèn vào innerHTML
        clan: u.clan,
        melee: u.melee,
        missile: u.missile,
        skill: u.skill || '-',
        skillDamageType: skillDmg,
        damageType: primaryDmg,
        meleePrimary, healer, rangedImmune, rangedImmuneExcept, skillMeleeOnly,
        armor: { cutting: u.c, blunt: u.b, piercing: u.p, explosive: u.e, magical: u.m, ...(Number.isFinite(u.f) ? { fire: u.f } : {}) }
    };
  });
}

// Danh sách đơn vị của bộ dữ liệu đang dùng.
let UNITS = [];

// ----------------------------------------------------------------------
// Nhãn tộc
// ----------------------------------------------------------------------

// Nhãn ngắn của tộc (badge) theo ngôn ngữ.
function getClanBadgeText(clan) {
    const t = TRANSLATIONS[currentLang];
    if (clan === 'Dragon') return t.dragonBadge;
    if (clan === 'Serpent') return t.serpentBadge;
    if (clan === 'Lotus') return t.lotusBadge;
    return t.wolfBadge;
}

// Tiêu đề cột/nhóm của tộc theo ngôn ngữ.
function getClanHeaderText(clan) {
    const t = TRANSLATIONS[currentLang];
    if (clan === 'Dragon') return t.dragonHeader;
    if (clan === 'Serpent') return t.serpentHeader;
    if (clan === 'Lotus') return t.lotusHeader;
    return t.wolfHeader;
}

// ----------------------------------------------------------------------
// Cảnh báo giáp lỗi
// ----------------------------------------------------------------------

// Các khóa giáp bắt buộc phải có số hợp lệ (cảnh báo bằng banner nếu thiếu / NaN; getDamageMultiplier tạm tính 100%).
const ARMOR_KEYS = ['cutting', 'blunt', 'piercing', 'explosive', 'magical'];

// Thu thập các đơn vị thiếu giáp / giáp không hợp lệ.
function collectArmorIssues(units) {
    const out = [];
    units.forEach(u => {
        const bad = ARMOR_KEYS.filter(k => !Number.isFinite(u.armor[k]));
        if (bad.length) out.push({ name: u.name, keys: bad });
    });
    return out;
}

// Hiện/ẩn banner cảnh báo dữ liệu (song ngữ) liệt kê tối đa 6 đơn vị có giáp lỗi.
function renderDataIssueBanner() {
    const el = byId('dataIssueBanner');
    if (!el) return;
    if (!armorIssues.length) { el.className = 'data-issue-banner'; el.innerHTML = ''; return; }
    const t = TRANSLATIONS[currentLang];
    const MAX = 6, n = armorIssues.length;
    const items = armorIssues.slice(0, MAX).map(i => `<strong>${escHtml(i.name)}</strong> (${i.keys.map(k => escHtml(t[k] || k)).join(', ')})`).join('; ');
    const more = n > MAX ? (currentLang === 'vi' ? ` … và ${n - MAX} đơn vị khác` : ` … and ${n - MAX} more`) : '';
    el.innerHTML = currentLang === 'vi'
        ? `⚠️ <strong>Cảnh báo dữ liệu:</strong> ${n} đơn vị bị thiếu hoặc sai giá trị giáp, được tạm tính là 100% nên các kết quả liên quan có thể không chính xác: ${items}${more}.`
        : `⚠️ <strong>Data warning:</strong> ${n} unit(s) have missing or invalid armor values, treated as 100%, so related results may be inaccurate: ${items}${more}.`;
    el.className = 'data-issue-banner show';
}

// Ghi chú "miễn nhiễm tầm xa (trừ ...)" của một đơn vị, kèm tên các ngoại lệ.
function rangedImmuneNote(unit) {
    const t = TRANSLATIONS[currentLang];
    const names = (unit.rangedImmuneExcept || []).map(id => { const x = UNITS.find(o => o.id === id); return x ? x.name : id; });
    return ' (' + t.rangedImmuneNote + (names.length ? t.rangedImmuneExcept + names.join(', ') : '') + ')';
}
