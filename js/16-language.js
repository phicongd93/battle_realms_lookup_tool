// ======================================================================
// MODULE: language — Chuyển ngôn ngữ
// Cập nhật chân trang và toàn bộ văn bản giao diện khi đổi ngôn ngữ.
// Phụ thuộc: i18n
// ======================================================================

// Cập nhật chân trang (tên, phiên bản, ngày cập nhật) theo ngôn ngữ.
function updateFooterText() {
    const t = TRANSLATIONS[currentLang];
    const footerDiv = document.querySelector('footer div:first-child');
    if (footerDiv) {
        footerDiv.textContent = `BRDL v${APP_VERSION} | ${t.lastUpdate} ${APP_LAST_UPDATE}`;
    }
}

// Khóa localStorage lưu ngôn ngữ.
const LANG_STORAGE_KEY = 'brLang';

// Đổi ngôn ngữ (en/vi): lưu lựa chọn, cập nhật tiêu đề/nhãn/hướng dẫn/tooltip và các <option> tĩnh, dựng lại cụm tab, hộp thoại Dữ liệu và tab 4, rồi nạp lại danh sách đơn vị và vẽ lại các tab.
function setLanguage(lang) {
    if (lang !== 'en' && lang !== 'vi') lang = 'en';
    currentLang = lang;
    document.documentElement.setAttribute('data-lang', lang);
    try {
        if (localStorage.getItem(LANG_STORAGE_KEY) !== lang) {
            localStorage.setItem(LANG_STORAGE_KEY, lang);
        }
    } catch (e) {}
    const t = TRANSLATIONS[lang];
    byId('langEnBtn').classList.toggle('active', lang === 'en');
    byId('langViBtn').classList.toggle('active', lang === 'vi');
    
    document.querySelector('h1').textContent = t.title;
    document.querySelector('p.subtitle').textContent = t.subtitle;
    byId('stickyBarTitle').textContent = t.stickyTitle;
    const bttBtn = byId('backToTopBtn');
    if (bttBtn) { bttBtn.setAttribute('aria-label', t.backToTop); }
    const bttTooltip = byId('bttTooltip');
    if (bttTooltip) { bttTooltip.textContent = t.backToTop; }
    const resetBtnEl = byId('stickyResetBtn');
    if (resetBtnEl) { resetBtnEl.textContent = t.resetBtn; resetBtnEl.title = t.resetTip; }
    const dmCloseEl = byId('dmClose');
    if (dmCloseEl) dmCloseEl.setAttribute('aria-label', t.closeLbl);
    document.title = t.pageTitle;
    document.documentElement.lang = lang;
    updateThemeBtn();
    renderSettingsTexts();
    updateStickyBarUI();

    // Nhãn của các ô lọc (id phần tử -> chuỗi dịch).
    const labelMap = {
        lblFilterClan: t.filterClanLabel,
        lblSelectUnit: t.selectUnitLabel,
        lblFilterTier: t.filterTierLabel,
        lblFilterCounterType: t.filterCounterTypeLabel,
        lblDisplayClan: t.displayClanLabel,
        lblLookupSort: t.lookupSortLabel,
        lblResistanceCategory: t.resistanceCategoryLabel,
        lblWeaknessDmg: t.weaknessDmgLabel,
        lblWeaknessUnitType: t.weaknessUnitTypeLabel,
        lblWeaknessDisplayClan: t.weaknessDisplayClanLabel,
        lblWeaknessSort: t.weaknessSortLabel,
        lblUnitA: t.unitALabel,
        lblUnitB: t.unitBLabel
    };
    Object.entries(labelMap).forEach(([id, text]) => {
        const el = byId(id);
        if (el) el.textContent = text;
    });
    
    renderTabClusters();
    
    renderDataModalTexts();
    renderDataIssueBanner();
    // Hộp hướng dẫn của 4 tab.
    byId('rulesLookup').innerHTML = t.lookupRules;
    byId('rulesWeakness').innerHTML = t.weaknessRules;
    byId('rulesCompare').innerHTML = t.compareRules;
    byId('rulesDbDiff').innerHTML = t.dbDiffRules;
    renderDbDiffTexts();
    
    updateLookupSortBtnLabel();
    updateWeaknessSortBtnLabel();
    
    const weakUnitSel = byId('stickyWeaknessUnitTypeSelect');
    if (weakUnitSel && weakUnitSel.options.length >= 3) {
        weakUnitSel.options[0].textContent = t.allUnitTypes;
        weakUnitSel.options[1].textContent = t.meleeOnly;
        weakUnitSel.options[2].textContent = t.missileOnly;
    }

    // Các ô dropdown checkbox (tộc, kiểu đánh, loại sát thương...): đổi nhãn tùy chọn, giữ nguyên mục đã tick.
    refreshStaticMsels();

    const weakDispSel = byId('stickyWeaknessDisplayClanSelect');
    if (weakDispSel && weakDispSel.options.length >= 5) {
        weakDispSel.options[0].textContent = t.allClans;
        weakDispSel.options[1].textContent = t.dragonClan;
        weakDispSel.options[2].textContent = t.serpentClan;
        weakDispSel.options[3].textContent = t.lotusClan;
        weakDispSel.options[4].textContent = t.wolfClan;
    }

    const resCatSel = byId('stickyResistanceCategorySelect');
    if (resCatSel && resCatSel.options.length >= 2) {
        resCatSel.options[0].textContent = t.weakOption;
        resCatSel.options[1].textContent = t.strongOption;
    }
    
    updateFooterText();
    
    populateLookupUnits();
    renderResults();
    renderWeaknessFilter();
    renderComparison();
    renderDbDiff();
    updateFilterStates();
    document.documentElement.classList.add('lang-ready');
}
