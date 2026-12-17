// ======================================================================
// MODULE: theme — Giao diện Sáng/Tối
// Đọc, áp dụng và lưu chủ đề màu.
// Phụ thuộc: i18n
// ======================================================================

// Khóa localStorage lưu chủ đề màu.
const THEME_STORAGE_KEY = 'brTheme';

// Chủ đề đang áp dụng: 'light' hoặc 'dark' (đọc từ thuộc tính data-theme của <html>).
function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

// Cập nhật nhãn và tooltip của nút đổi chủ đề theo chủ đề + ngôn ngữ hiện tại.
function updateThemeBtn() {
    const btn = byId('themeToggleBtn');
    if (!btn) return;
    const t = TRANSLATIONS[currentLang];
    const isLight = getTheme() === 'light';
    btn.textContent = isLight ? t.themeToDark : t.themeToLight;
    const tip = isLight ? t.themeToDarkTip : t.themeToLightTip;
    btn.title = tip;
    btn.setAttribute('aria-label', tip);
}

// Áp dụng chủ đề lên <html> rồi cập nhật nút.
function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
    updateThemeBtn();
}

// Đổi Sáng <-> Tối và lưu lựa chọn vào localStorage.
function toggleTheme() {
    const next = getTheme() === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch (e) {}
}
