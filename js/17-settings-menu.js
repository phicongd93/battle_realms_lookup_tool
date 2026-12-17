// ======================================================================
// MODULE: settings-menu — Menu cài đặt
// Menu bánh răng, lưu/nạp cài đặt, nút ghim thanh sticky.
// Phụ thuộc: ui-state, i18n
// ======================================================================

// ----------------------------------------------------------------------
// Lưu / áp dụng cài đặt
// ----------------------------------------------------------------------

// Menu cài đặt (bánh răng), nút ghim thanh sticky, nút xóa ô nhập.
// Cài đặt lưu ở localStorage dưới khóa này (JSON).
const SETTINGS_STORE_KEY = 'brSettings';

// Đọc cài đặt đã lưu vào các biến settings*.
function loadSettings() {
    try {
        const o = JSON.parse(localStorage.getItem(SETTINGS_STORE_KEY) || '{}') || {};
        settingsAutoOpen = o.autoOpen !== false;
        settingsHideHelp = o.hideHelp === true;
        settingsHideTips = o.hideTips === true;
        settingsHighlight = o.highlight === true;
        settingsLockReload = o.lockReload !== false;
        settingsAutoScroll = o.autoScroll !== false;
        settingsNoStepScroll = o.noStepScroll === true;
        settingsNoSmooth = o.noSmooth === true;
        settingsCompact = o.compact === true;
        settingsAntiMis = o.antiMis !== false;
    } catch (e) { /* localStorage không khả dụng: dùng mặc định */ }
}

// Lưu cài đặt hiện tại vào localStorage.
function saveSettings() {
    try { localStorage.setItem(SETTINGS_STORE_KEY, JSON.stringify({ autoOpen: settingsAutoOpen, hideHelp: settingsHideHelp, hideTips: settingsHideTips, highlight: settingsHighlight, lockReload: settingsLockReload, autoScroll: settingsAutoScroll, noStepScroll: settingsNoStepScroll, noSmooth: settingsNoSmooth, compact: settingsCompact, antiMis: settingsAntiMis })); } catch (e) {}
}

// Áp dụng cài đặt lên giao diện (class của <body>/<html>, tick checkbox, thanh sticky).
function applySettings() {
    document.body.classList.toggle('hide-help', settingsHideHelp);
    document.body.classList.toggle('hide-tips', settingsHideTips);
    document.body.classList.toggle('hl-uncolored', settingsHighlight);
    document.documentElement.classList.toggle('lock-reload', settingsLockReload);
    document.body.classList.toggle('no-smooth', settingsNoSmooth);
    document.body.classList.toggle('compact-mode', settingsCompact);
    const a = byId('stgAutoOpen'), h = byId('stgHideHelp'), s = byId('stgAutoScroll'), n = byId('stgNoStep');
    if (a) a.checked = settingsAutoOpen;
    if (h) h.checked = settingsHideHelp;
    const ht = byId('stgHideTips'); if (ht) ht.checked = settingsHideTips;
    const hl = byId('stgHighlight'); if (hl) hl.checked = settingsHighlight;
    const lr = byId('stgLockReload'); if (lr) lr.checked = settingsLockReload;
    if (s) s.checked = settingsAutoScroll;
    if (n) n.checked = settingsNoStepScroll;
    const ns = byId('stgNoSmooth'); if (ns) ns.checked = settingsNoSmooth;
    const c = byId('stgCompact'); if (c) c.checked = settingsCompact;
    const am = byId('stgAntiMis'); if (am) am.checked = settingsAntiMis;
    syncBarHeightVar(); // --bar-h chỉ được cập nhật ở Chế độ màn hình nhỏ
    checkTabNavVisibility(); // thanh sticky ở đáy: điều kiện hiện cụm tab pill khác
}

// Đóng menu cài đặt.
function closeSettingsMenu() {
    const m = byId('stickySettingsMenu'), g = byId('stickyGearBtn');
    if (m) m.classList.remove('open');
    if (g) g.setAttribute('aria-expanded', 'false');
}

// Mở/đóng menu cài đặt (đóng các menu/ô khác trước).
function toggleSettingsMenu() {
    if (isStickyCollapsed && antiMisActive()) return; // thanh sticky đóng: chỉ mở được menu khi KHÔNG bật Chống chạm nhầm
    const m = byId('stickySettingsMenu'), g = byId('stickyGearBtn');
    if (!m || !g) return;
    const willOpen = !m.classList.contains('open');
    closeAllTabMenus(); // đóng menu tab + dropdown checkbox (và chính menu này)
    if (willOpen) { m.classList.add('open'); g.setAttribute('aria-expanded', 'true'); }
}

// ----------------------------------------------------------------------
// Văn bản và khởi tạo menu
// ----------------------------------------------------------------------

// Cập nhật văn bản của menu cài đặt và nút ghim/reset theo ngôn ngữ.
function renderSettingsTexts() {
    const t = TRANSLATIONS[currentLang];
    const set = (id, txt) => { const e = byId(id); if (e) e.textContent = txt; };
    set('stgReset', '↺ ' + t.stgReset);
    set('stgAutoOpenTxt', t.stgAutoOpen);
    set('stgAutoScrollTxt', t.stgAutoScroll);
    set('stgNoStepTxt', t.stgNoStep);
    set('stgNoSmoothTxt', t.stgNoSmooth);
    set('stgHideHelpTxt', t.stgHideHelp);
    set('stgHideTipsTxt', t.stgHideTips);
    set('stgHighlightTxt', t.stgHighlight);
    set('stgLockReloadTxt', t.stgLockReload);
    const lrLbl = byId('stgLockReloadLbl'); if (lrLbl) lrLbl.title = t.stgLockReloadTip;
    set('stgCompactTxt', t.stgCompact);
    set('stgAntiMisTxt', t.stgAntiMis);
    const amLbl = byId('stgAntiMisLbl'); if (amLbl) amLbl.title = t.stgAntiMisTip;
    set('stgData', t.stgData);
    const th = byId('stgTheme');
    if (th) { const light = getTheme() === 'light'; th.textContent = light ? t.themeToDark : t.themeToLight; th.title = light ? t.themeToDarkTip : t.themeToLightTip; }
    const lEn = byId('stgLangEn'), lVi = byId('stgLangVi');
    if (lEn) lEn.classList.toggle('active', currentLang === 'en');
    if (lVi) lVi.classList.toggle('active', currentLang === 'vi');
    const g = byId('stickyGearBtn');
    if (g) { g.title = t.settingsTip; g.setAttribute('aria-label', t.settingsTip); }
    document.querySelectorAll('.input-clear-btn').forEach(b => { b.title = t.clearTip; b.setAttribute('aria-label', t.clearTip); });
}

// Khởi tạo menu cài đặt: nạp cài đặt, gắn sự kiện cho checkbox, nút ghim, nút Reset, nút Data/Theme/Ngôn ngữ và nút xóa ô nhập.
function initSettingsMenu() {
    loadSettings();
    applySettings();
    renderSettingsTexts();
    // Thanh sticky đóng + Chống chạm nhầm đang có hiệu lực: để handler của thanh mở thanh ra (không mở menu). Còn lại: mở/đóng menu.
    byId('stickyGearBtn').addEventListener('click', () => { if (!isStickyCollapsed || !antiMisActive()) toggleSettingsMenu(); });
    byId('stgAutoOpen').addEventListener('change', e => { settingsAutoOpen = e.target.checked; saveSettings(); });
    byId('stgAutoScroll').addEventListener('change', e => { settingsAutoScroll = e.target.checked; saveSettings(); });
    byId('stgNoStep').addEventListener('change', e => { settingsNoStepScroll = e.target.checked; saveSettings(); });
    byId('stgNoSmooth').addEventListener('change', e => { settingsNoSmooth = e.target.checked; applySettings(); saveSettings(); }); // chỉ đổi class: không làm trang co giãn, không cần cuộn
    byId('stgHideHelp').addEventListener('change', e => {
        settingsHideHelp = e.target.checked;
        suppressScrollCollapse(1200); // ẩn/hiện hộp hướng dẫn làm trang co giãn, trình duyệt có thể bù cuộn
        applySettings(); saveSettings();
        lockCardScroll(400);
        window.scrollTo({ top: 0, behavior: 'auto' }); // tick hoặc bỏ tick đều cuộn về đầu trang
        lastScrollY = window.scrollY;
    });
    byId('stgHideTips').addEventListener('change', e => {
        settingsHideTips = e.target.checked;
        applySettings(); saveSettings(); // chỉ ẩn/hiện tooltip (position:absolute) nên không làm trang co giãn, không cần cuộn
    });
    byId('stgHighlight').addEventListener('change', e => {
        settingsHighlight = e.target.checked;
        applySettings(); saveSettings(); // chỉ đổi class màu/đậm, không đổi kích thước nên không cần cuộn
    });
    byId('stgLockReload').addEventListener('change', e => {
        settingsLockReload = e.target.checked;
        applySettings(); saveSettings(); // chỉ đổi class trên <html>: không làm trang co giãn, không cần cuộn
    });
    byId('stgCompact').addEventListener('change', e => {
        settingsCompact = e.target.checked;
        suppressScrollCollapse(1200); // bố cục đổi (thanh sticky lên/xuống, vùng đầu trang ẩn/hiện): trình duyệt có thể bù cuộn
        applySettings(); saveSettings();
        lockCardScroll(400);
        window.scrollTo({ top: 0, behavior: 'auto' });
        lastScrollY = window.scrollY;
        updateStickyBarUI();
    });
    byId('stgAntiMis').addEventListener('change', e => {
        settingsAntiMis = e.target.checked;
        saveSettings();
        updateStickyBarUI(); // bật/tắt lớp tối; thanh sticky đang đóng + bật Chống chạm nhầm thì menu cài đặt đóng lại
    });
    // Lớp tối (Chống chạm nhầm): chạm = đóng thanh sticky, cú chạm bị nuốt tại đây nên không kích hoạt nút bên dưới. Cuộn trang vẫn như cũ.
    byId('antiMisOverlay').addEventListener('click', e => {
        e.stopPropagation();
        closeAllTabMenus();
        setStickyCollapsed(true);
    });
    // Chế độ màn hình nhỏ: Data / Theme / Ngôn ngữ nằm trong menu cài đặt (các nút gốc ở đầu trang bị ẩn bằng CSS, vẫn tồn tại).
    byId('stgData').addEventListener('click', () => { closeSettingsMenu(); openDataModal(); });
    byId('stgTheme').addEventListener('click', () => { toggleTheme(); renderSettingsTexts(); });
    byId('stgLangEn').addEventListener('click', () => setLanguage('en'));
    byId('stgLangVi').addEventListener('click', () => setLanguage('vi'));
    byId('stgReset').addEventListener('click', () => {
        settingsAutoOpen = true; settingsHideHelp = false; settingsHideTips = false; settingsHighlight = false; settingsLockReload = true; settingsAutoScroll = true; settingsNoStepScroll = false; settingsNoSmooth = false; settingsCompact = false; settingsAntiMis = true;
        suppressScrollCollapse(1200);
        applySettings(); saveSettings();
        updateStickyBarUI();
    });
    byId('stickyPinBtn').addEventListener('click', () => {
        stickyHoldOpen = !stickyHoldOpen;
        updateStickyBarUI();
    });
    stickyBarEl.addEventListener('click', e => {
        const b = e.target.closest ? e.target.closest('.input-clear-btn') : null;
        if (!b) return;
        const i = byId(b.getAttribute('data-clear-for'));
        if (!i) return;
        i.value = '';
        i.dispatchEvent(new Event('input', { bubbles: true })); // chạy lại lọc (có debounce) + cập nhật badge/nút xóa
        i.focus({ preventScroll: true });
    });
}
