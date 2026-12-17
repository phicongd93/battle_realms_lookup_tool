// ======================================================================
// MODULE: tabs — Cụm tab chính & cụm tab pill
// Chuyển tab, menu tab, bố cục và hiệu ứng dãy tab gần đây.
// Phụ thuộc: i18n, utils, ui-state, sticky-bar
// ======================================================================

// ----------------------------------------------------------------------
// Chuyển tab
// ----------------------------------------------------------------------

// Chuyển tab: lưu vị trí cuộn của tab cũ, hiện nội dung/bộ lọc/hộp hướng dẫn của tab mới, cập nhật cụm tab và thanh sticky. Tab Database Diff không tự mở thanh sticky (và đóng nếu đang mở, trừ khi đang ghim).
// scrollToTop = false (đổi từ cụm tab pill): không cuộn lên đầu mà khôi phục vị trí cuộn đã nhớ của tab đó.
function switchTab(tabId, scrollToTop = true) {
    const def = TAB_REGISTRY.find(d => d.id === tabId);
    if (!def) return;
    const prevTabId = activeTabId;
    const keepY = window.scrollY;
    if (tabId !== prevTabId) tabScrollMemory[prevTabId] = keepY;
    ignoreScrollCollapseUntil = Date.now() + 650;
    if (scrollToTop) {
        lastScrollY = 0;
        window.scrollTo({ top: 0, behavior: 'auto' });
    }
    activeTabId = tabId;
    touchRecentTab(tabId);
    // Tự mở thanh sticky khi đổi tab (theo cài đặt). Ngoại lệ tab Database Diff: không mở, và nếu thanh đang mở thì tự đóng
    // (đang ghim thì giữ mở: setStickyCollapsed từ chối thu gọn).
    if (tabId === 'tabDbDiff') { if (tabId !== prevTabId) setStickyCollapsed(true); }
    else if (settingsAutoOpen) setStickyCollapsed(false);
    document.querySelectorAll('.tab-content').forEach(el => el.classList.toggle('active', el.id === tabId));
    document.querySelectorAll('.tab-filter-group').forEach(g => {
        g.style.display = (g.getAttribute('data-tab') === tabId) ? 'block' : 'none';
    });
    document.querySelectorAll('.tab-rule-box').forEach(r => {
        r.style.display = (r.id === def.ruleId) ? 'block' : 'none';
    });
    if (def.onShow) def.onShow();
    closeAllTabMenus();
    renderTabClusters();
    updateStickyBarUI();
    // Đổi tab từ cụm tab pill (không cuộn lên đầu, không căn lại đầu kết quả): khôi phục vị trí cuộn đã nhớ của tab đó
    // (chưa từng mở thì giữ nguyên vị trí hiện tại) để trang không nhảy khi chuyển qua lại đối chiếu.
    if (!scrollToTop) {
        const mem = tabScrollMemory[tabId];
        restoreScrollPos(tabId !== prevTabId && mem !== undefined ? mem : keepY);
    }
    updateFilterStates();
}

// Màn hình dọc nhỏ (<= 640px)?
function isMobileView() {
    return window.matchMedia('(max-width: 640px)').matches;
}

// Đánh dấu tab vừa chọn cho mọi cụm; mỗi cụm tự quyết khi dàn lại: đang hiện đủ thì giữ chỗ, đang bị ẩn/cắt thì chèn lên đầu có hiệu ứng.
function touchRecentTab(tabId) {
    tabClusters.forEach(c => { c.pendingPromote = tabId; });
}

// ----------------------------------------------------------------------
// Menu tab
// ----------------------------------------------------------------------

// Đóng menu tab khi trang cuộn. Cuộn do chương trình gây ra (trong cửa sổ suppressScrollCollapse) chỉ đóng menu tab, KHÔNG đóng dropdown checkbox đang tick dở.
function closeMenusOnScroll() {
    closeAllTabMenus(Date.now() < ignoreScrollCollapseUntil);
}

// Đóng menu của mọi cụm tab; nếu không giữ keepSelect thì đóng luôn dropdown checkbox và menu cài đặt.
function closeAllTabMenus(keepSelect) {
    tabClusters.forEach(c => {
        c.menuDropdown.classList.remove('open');
        c.menuBtn.classList.remove('open');
        c.menuBtn.setAttribute('aria-expanded', 'false');
    });
    if (!keepSelect) msClose();
    if (!keepSelect) closeSettingsMenu();
}

// Đặt vị trí menu tab sổ xuống, giữ trong màn hình.
function positionTabMenu(c) {
    const dd = c.menuDropdown;
    dd.style.left = '0px';
    const r = dd.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const pad = 8;
    let shift = 0;
    if (r.right > vw - pad) shift = (vw - pad) - r.right;
    if (r.left + shift < pad) shift = pad - r.left;
    dd.style.left = shift + 'px';
}

// Mở/đóng menu tab của một cụm.
function toggleTabMenu(c) {
    const willOpen = !c.menuDropdown.classList.contains('open');
    closeAllTabMenus();
    if (willOpen) {
        c.menuDropdown.classList.add('open');
        c.menuBtn.classList.add('open');
        c.menuBtn.setAttribute('aria-expanded', 'true');
        positionTabMenu(c);
    }
}

// ----------------------------------------------------------------------
// Bố cục và hiệu ứng cụm tab
// ----------------------------------------------------------------------

// Chia các tab (theo thứ tự order) vào tối đa maxRows hàng; tab cuối ở hàng cuối được phép hiện một phần.
// Trả về { rows, full }: full = các tab hiện ĐỦ (không bị cắt).
function partitionTabs(order, widths, gap, avail, cw, maxRows) {
    const rows = [[]], full = new Set();
    let r = 0, used = 0;
    const rowAvail = (i) => (i === 0 ? avail : cw);
    for (const id of order) {
        const w = widths[id];
        const row = rows[r];
        const cap = rowAvail(r);
        const need = (row.length ? gap : 0) + w;
        if (used + need <= cap + 0.5) { row.push(id); used += need; full.add(id); }
        else if (row.length === 0) { row.push(id); used = cap; if (w <= cap + 0.5) full.add(id); }
        else if (r < maxRows - 1) { rows.push([id]); r++; used = w; if (w <= cw + 0.5) full.add(id); }
        else {
            if (cap - used - gap >= MIN_PARTIAL_TAB_PX) row.push(id); // hiện một phần, hàng sẽ cắt phần thừa
            break;
        }
    }
    return { rows, full };
}

// Hiệu ứng cuộn + fade của cụm tab (FLIP): tab cũ trượt sang chỗ mới, tab mới fade-in từ trái, tab bị đẩy ra fade-out. Đây là thời lượng (ms).
const TAB_ANIM_MS = 300; // Tăng nhẹ lên 300ms để hiệu ứng Slide Reveal + Push mượt và rõ nhịp hơn

// Chụp vị trí hiện tại của các nút tab (bước "First" của FLIP).
function captureTabRects(c) {
    const m = {};
    Object.keys(c.buttons).forEach(id => {
        const b = c.buttons[id];
        if (!b.isConnected) return;
        const r = b.getBoundingClientRect();
        if (!r.width) return;
        const cs = getComputedStyle(b);
        m[id] = { l: r.left, t: r.top, w: r.width, h: r.height, fs: cs.fontSize, pad: cs.padding, fw: cs.fontWeight };
    });
    return m;
}

// Chạy hiệu ứng chuyển bố cục cụm tab từ vị trí cũ sang mới.
function playTabLayoutAnim(c, before, promotedId) {
    if (!before || !Object.keys(before).length || !Element.prototype.animate) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const easeSmooth = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const vpRect = c.container.getBoundingClientRect();

    // Hàm tạo hiệu ứng bản sao trượt chui vào sau biên phải và mờ dần
    const spawnExitGhost = (btn, oldRect) => {
        const g = btn.cloneNode(true);
        g.removeAttribute('data-tab');
        g.tabIndex = -1;
        g.setAttribute('aria-hidden', 'true');

        const initialRightClip = Math.max(0, (oldRect.l + oldRect.w) - vpRect.right);
        const slideDist = 28;

        Object.assign(g.style, {
            position: 'fixed',
            left: oldRect.l + 'px',
            top: oldRect.t + 'px',
            width: oldRect.w + 'px',
            height: oldRect.h + 'px',
            margin: '0',
            boxSizing: 'border-box',
            pointerEvents: 'none',
            zIndex: '999',
            fontSize: oldRect.fs,
            padding: oldRect.pad,
            fontWeight: oldRect.fw
        });
        document.body.appendChild(g);

        const an = g.animate([
            {
                opacity: 1,
                transform: 'translateX(0px)',
                clipPath: `inset(0px ${initialRightClip}px 0px 0px)`
            },
            {
                opacity: 0,
                transform: `translateX(${slideDist}px)`,
                clipPath: `inset(0px ${initialRightClip + slideDist}px 0px 0px)`
            }
        ], {
            duration: TAB_ANIM_MS * 0.9,
            easing: easeSmooth,
            fill: 'forwards'
        });
        an.onfinish = () => g.remove();
    };

    Object.keys(c.buttons).forEach(id => {
        // Mỗi nút: mới hiện hoặc vừa được đẩy lên đầu -> trượt vào từ trái; vẫn hiện -> trượt từ vị trí cũ; bị ẩn -> bản sao mờ dần trượt ra.
        const b = c.buttons[id], o = before[id];
        const isPromoted = (id === promotedId);
        // Hủy ngay animation cũ trên mọi nút trước khi chạy nhịp mới
        if (b.getAnimations) b.getAnimations().forEach(a => a.cancel());

        if (b.isConnected) {

            const r = b.getBoundingClientRect();
            if (!r.width) return;

            if (!o || isPromoted) {
                if (o && !isPromoted) spawnExitGhost(b, o);

                // Bỏ fill: 'both' để không khóa cứng thuộc tính transform và không giữ layer rác trên GPU
                b.animate([
                    {
                        opacity: 0,
                        transform: 'translateX(-100%)',
                        clipPath: 'inset(0 0 0 100%)'
                    },
                    {
                        opacity: 1,
                        transform: 'translateX(0)',
                        clipPath: 'inset(0 0 0 0%)'
                    }
                ], {
                    duration: TAB_ANIM_MS,
                    easing: easeSmooth
                });
            } else {
                const dx = o.l - r.left, dy = o.t - r.top;
                if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
                    b.animate([
                        { transform: `translate(${dx}px, ${dy}px)` },
                        { transform: 'translate(0, 0)' }
                    ], {
                        duration: TAB_ANIM_MS,
                        easing: easeSmooth
                    });
                }
            }
        } else if (o) {
            spawnExitGhost(b, o);
        }
    });
}

// Tính kích thước và chia các nút tab vào từng hàng phù hợp với chiều rộng vùng chứa, rồi áp dụng bố cục (kèm hiệu ứng).
function layoutTabCluster(c) {
    if (c.isLayouting) return;
    if (c.kind === 'pill' && stickyBarEl.classList.contains('hide-sticky-pills')) return;
    const cw = c.container.getBoundingClientRect().width;
    if (!cw) return; // cụm đang ẩn (giữ pendingPromote để áp dụng khi cụm hiện ra)
    c.isLayouting = true;
    try {
        const gap = parseFloat(getComputedStyle(c.container).columnGap) || 0;
        const avail = cw - c.menuWrap.getBoundingClientRect().width - gap;
        const maxRows = Math.max(1, c.maxRows());
        const focused = c.viewport.contains(document.activeElement) ? document.activeElement : null;
        const promote = c.pendingPromote;
        c.pendingPromote = null;
        const before = promote ? captureTabRects(c) : null;

        // 1. Đo và lưu lại chiều rộng tự nhiên của từng nút tab theo ngôn ngữ đang dùng
        if (!c.cachedWidths || c.cachedLang !== currentLang) {
            const probe = document.createElement('div');
            probe.className = 'tab-row';
            probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:max-content;overflow:visible;gap:' + gap + 'px;';
            TAB_REGISTRY.forEach(def => probe.appendChild(c.buttons[def.id].cloneNode(true)));
            c.container.appendChild(probe);
            const wMap = {};
            Array.from(probe.children).forEach((el, idx) => {
                wMap[TAB_REGISTRY[idx].id] = el.getBoundingClientRect().width;
            });
            probe.remove();
            c.cachedWidths = wMap;
            c.cachedLang = currentLang;
        }
        const widths = c.cachedWidths;

        // 2. Chia hàng (hàng đầu nằm cạnh nút Menu; các hàng sau dùng toàn bộ bề rộng); chèn tab vừa chọn lên đầu nếu đang bị ẩn/cắt
        let part = partitionTabs(c.order, widths, gap, avail, cw, maxRows);
        const allTabsShownFull = part.full.size === TAB_REGISTRY.length;
        let isClipped = false;
        if (!allTabsShownFull && promote && c.buttons[promote] && c.buttons[promote].isConnected) {
            const clipHost = c.buttons[promote].closest('.tab-row') || c.viewport;
            const hostR = clipHost.getBoundingClientRect();
            const btnR = c.buttons[promote].getBoundingClientRect();
            if (hostR.width > 0) {
                isClipped = btnR.right > hostR.right + 1.5 || btnR.left < hostR.left - 1.5;
            }
        }
        let moved = false;
        if (!allTabsShownFull && promote && (!part.full.has(promote) || isClipped)) {
            c.order = [promote].concat(c.order.filter(id => id !== promote));
            part = partitionTabs(c.order, widths, gap, avail, cw, maxRows);
            moved = true;
        }
        const rows = part.rows;

        // 3. Dựng DOM (tất cả các hàng đều nằm chung trong c.viewport)
        c.viewport.textContent = '';
        c.viewport.scrollLeft = 0;
        rows.forEach((ids, i) => {
            const rowEl = document.createElement('div');
            rowEl.className = i === 0 ? 'tab-row' : 'tab-row tab-row-extra';
            rowEl.style.gap = gap + 'px';
            ids.forEach(id => rowEl.appendChild(c.buttons[id]));
            c.viewport.appendChild(rowEl);
            rowEl.scrollLeft = 0;
        });
        c.container.classList.toggle('multi-row', rows.length > 1);
        if (focused && document.body.contains(focused)) focused.focus({ preventScroll: true });
        if (moved) playTabLayoutAnim(c, before, promote);
    } finally {
        c.isLayouting = false;
    }
}

// Vẽ lại nhãn/tooltip/menu của mọi cụm tab theo ngôn ngữ và tab đang mở rồi dàn lại.
function renderTabClusters() {
    const t = TRANSLATIONS[currentLang];
    tabClusters.forEach(c => {
        const lbl = c.menuBtn.querySelector('.menu-label');
        if (lbl && lbl.textContent !== t.menuLabel) lbl.textContent = t.menuLabel;
        c.menuBtn.title = t.menuTip;
        c.menuBtn.setAttribute('aria-label', t.menuTip);
        TAB_REGISTRY.forEach(def => {
            const isActive = def.id === activeTabId;
            const b = c.buttons[def.id];
            const text = t[def[c.labelKey]];
            if (b.textContent !== text) b.textContent = text;
            b.classList.toggle('active', isActive);
            const it = c.menuItems[def.id];
            const itLbl = it.querySelector('.tab-menu-item-label');
            if (itLbl.textContent !== t[def.labelKey]) itLbl.textContent = t[def.labelKey];
            it.classList.toggle('active', isActive);
        });
        layoutTabCluster(c);
    });
}

// ----------------------------------------------------------------------
// Khởi tạo cụm tab
// ----------------------------------------------------------------------

// Tạo hai cụm tab: "main" (cụm tab chính) và "pill" (cụm tab pill trên thanh sticky). Mỗi cụm có nút cho từng tab, menu thả xuống và dàn lại bố cục khi chiều rộng vùng chứa đổi (gộp theo khung hình).
function initTabClusters() {
    const defs = [
        { kind: 'main', containerId: 'mainTabNav', menuWrapId: 'mainMenuWrap', menuBtnId: 'mainMenuBtn', menuDdId: 'mainMenuDropdown', viewportId: 'mainTabViewport', btnClass: 'tab-btn', labelKey: 'labelKey', scrollTop: true, maxRows: () => isMobileView() ? 2 : 1 },
        { kind: 'pill', containerId: 'stickyTabPills', menuWrapId: 'stickyMenuWrap', menuBtnId: 'stickyMenuBtn', menuDdId: 'stickyMenuDropdown', viewportId: 'stickyTabViewport', btnClass: 'sticky-tab-pill', labelKey: 'pillKey', scrollTop: false, maxRows: () => 1 }
    ];
    defs.forEach(d => {
        const c = {
            kind: d.kind, btnClass: d.btnClass, labelKey: d.labelKey, scrollTop: d.scrollTop, maxRows: d.maxRows,
            container: byId(d.containerId),
            menuWrap: byId(d.menuWrapId),
            menuBtn: byId(d.menuBtnId),
            menuDropdown: byId(d.menuDdId),
            viewport: byId(d.viewportId),
            buttons: {}, menuItems: {}, lastW: -1,
            order: TAB_REGISTRY.map(x => x.id), pendingPromote: null
        };
        if (!c.container || !c.menuWrap || !c.menuBtn || !c.menuDropdown || !c.viewport) return;

        TAB_REGISTRY.forEach(def => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = c.btnClass;
            b.setAttribute('data-tab', def.id);
            b.addEventListener('pointerdown', (e) => {
                // Ngăn trình duyệt tự cuộn ngang phần tử overflow:hidden khi focus vào nút bị cắt một phần
                e.preventDefault();
            });
            b.addEventListener('click', (e) => {
                if (c.kind === 'pill') e.stopPropagation();
                switchTab(def.id, c.scrollTop);
            });
            c.buttons[def.id] = b;

            const it = document.createElement('button');
            it.type = 'button';
            it.className = 'tab-menu-item';
            it.setAttribute('role', 'menuitem');
            it.innerHTML = '<span class="tab-menu-item-label"></span><span class="tab-menu-item-check" aria-hidden="true">✓</span>';
            it.addEventListener('click', (e) => {
                e.stopPropagation();
                switchTab(def.id, c.scrollTop);
            });
            c.menuDropdown.appendChild(it);
            c.menuItems[def.id] = it;
        });

        c.menuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleTabMenu(c);
        });
        tabClusters.push(c);
    });

    // Dàn lại các cụm tối đa một lần mỗi khung hình.
    const queueLayout = () => {
        if (clusterLayoutQueued) return;
        clusterLayoutQueued = true;
        requestAnimationFrame(() => {
            clusterLayoutQueued = false;
            tabClusters.forEach(layoutTabCluster);
        });
    };
    if ('ResizeObserver' in window) {
        // Dàn lại khi chiều rộng vùng chứa của cụm đổi.
        const ro = new ResizeObserver(entries => {
            let need = false;
            entries.forEach(en => {
                const c = tabClusters.find(x => x.container === en.target);
                if (!c) return;
                const w = en.contentRect.width;
                if (Math.abs(w - c.lastW) > 0.5) { c.lastW = w; need = true; }
            });
            if (need) queueLayout();
        });
        tabClusters.forEach(c => ro.observe(c.container));
    }

    renderTabClusters();
}
