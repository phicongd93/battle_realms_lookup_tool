// ======================================================================
// MODULE: multiselect — Ô lọc dropdown checkbox
// Thành phần chọn nhiều giá trị (MSEL) dùng trong Bộ lọc nhanh.
// Phụ thuộc: i18n, ui-state
// ======================================================================

// ----------------------------------------------------------------------
// Trạng thái
// ----------------------------------------------------------------------

// Kho trạng thái các ô dropdown checkbox theo id. Không tick gì = TẤT CẢ; msGet(id) trả về mảng giá trị đã tick (theo thứ tự tùy chọn), [] nghĩa là không thu hẹp.
// Bảng chọn (panel) gắn vào <body> với position:fixed để không bị thanh sticky cắt mất.
const MSEL = {};

// Id ô dropdown đang mở (null nếu không có).
let msOpenId = null;

// Phần tử panel dùng chung cho mọi ô (tạo lười ở lần mở đầu tiên).
let msPanelEl = null;

// ----------------------------------------------------------------------
// Tạo ô và đọc/ghi giá trị
// ----------------------------------------------------------------------

// Biến một thẻ trống thành ô dropdown checkbox.
// opts.defaultAll: mặc định tick HẾT (hết = tất cả, không tick = Không có); opts.noneLabel: hàm trả nhãn khi không tick gì.
function msInit(id, allLabelFn, opts) {
    const host = byId(id);
    if (!host || MSEL[id]) return;
    host.classList.add('msel');
    host.innerHTML = '<button type="button" class="msel-btn" aria-haspopup="listbox" aria-expanded="false"><span class="msel-text"></span><span class="msel-count" hidden></span><span class="msel-caret" aria-hidden="true">▾</span></button>';
    const st = { host, btn: host.querySelector('.msel-btn'), opts: [], values: new Set(), allLabel: allLabelFn, defaultAll: !!(opts && opts.defaultAll), noneLabel: (opts && opts.noneLabel) || allLabelFn };
    MSEL[id] = st;
    st.btn.addEventListener('click', e => { e.stopPropagation(); msToggle(id); });
    msRender(id);
}

// Các giá trị đã tick của ô (theo thứ tự tùy chọn); [] nếu không có.
function msGet(id) {
    const st = MSEL[id];
    return st ? st.opts.filter(o => st.values.has(o[0])).map(o => o[0]) : [];
}

// Phát sự kiện "change" để các bộ lắng nghe vẽ lại kết quả.
function msFire(host) { host.dispatchEvent(new Event('change', { bubbles: true })); }

// Vẽ lại nhãn, số đếm và trạng thái "đang có chọn" của nút ô.
function msRender(id) {
    const st = MSEL[id];
    if (!st) return;
    const sel = st.opts.filter(o => st.values.has(o[0]));
    const allOn = st.defaultAll && st.opts.length > 0 && sel.length === st.opts.length; // trạng thái mặc định của ô defaultAll
    const txt = st.defaultAll
        ? ((allOn || !st.opts.length) ? st.allLabel() : (sel.length ? sel.map(o => o[1]).join(', ') : st.noneLabel()))
        : (sel.length ? sel.map(o => o[1]).join(', ') : st.allLabel());
    st.btn.querySelector('.msel-text').textContent = txt;
    st.btn.title = txt;
    const c = st.btn.querySelector('.msel-count');
    c.hidden = !sel.length || allOn;
    c.textContent = sel.length;
    st.host.classList.toggle('has-sel', st.defaultAll ? (st.opts.length > 0 && !allOn) : sel.length > 0);
    if (msOpenId === id) msSyncPanel();
    updateFilterStates();
}

// Đặt lại danh sách tùy chọn (giữ các mục đã tick nếu còn tồn tại). pairs = [[giá_trị, nhãn], ...]
function msSetOptions(id, pairs) {
    const st = MSEL[id];
    if (!st) return;
    st.opts = pairs.map(p => [String(p[0]), p[1]]);
    const valid = new Set(st.opts.map(o => o[0]));
    st.values = new Set(Array.from(st.values).filter(v => valid.has(v)));
    if (msOpenId === id) msBuildPanel(id);
    msRender(id);
}

// Đặt các giá trị được tick; silent = true thì không phát sự kiện change.
function msSet(id, arr, silent) {
    const st = MSEL[id];
    if (!st) return;
    const valid = new Set(st.opts.map(o => o[0]));
    st.values = new Set((arr || []).map(String).filter(v => valid.has(v)));
    msRender(id);
    if (!silent) msFire(st.host);
}

// ----------------------------------------------------------------------
// Panel danh sách checkbox
// ----------------------------------------------------------------------

// Tạo (một lần) panel danh sách checkbox dùng chung và gắn các sự kiện của nó.
function msEnsurePanel() {
    if (msPanelEl) return msPanelEl;
    const p = document.createElement('div');
    p.className = 'msel-panel';
    p.setAttribute('role', 'listbox');
    p.setAttribute('aria-multiselectable', 'true');
    document.body.appendChild(p);
    p.addEventListener('change', e => {
        const cb = e.target;
        if (!cb || cb.type !== 'checkbox' || !msOpenId) return;
        const st = MSEL[msOpenId];
        if (cb.checked) st.values.add(cb.value); else st.values.delete(cb.value);
        suppressScrollCollapse();
        msRender(msOpenId);
        msFire(st.host);
        suppressScrollCollapse(); // đặt lại sau khi render xong (render nặng có thể làm cửa sổ cũ hết hạn trước khi sự kiện cuộn tới)
    });
    p.addEventListener('click', e => {
        const b = e.target.closest ? e.target.closest('.msel-clear') : null;
        if (b && msOpenId) {
            const st = MSEL[msOpenId];
            if (st.defaultAll && st.values.size === 0) st.values = new Set(st.opts.map(o => o[0])); // đang None: nút là "Tick all"
            else st.values.clear();
            suppressScrollCollapse();
            msRender(msOpenId);
            msFire(st.host);
            suppressScrollCollapse();
        }
    });
    ['wheel', 'touchmove'].forEach(ev => {
        p.addEventListener(ev, e => { e.stopPropagation(); }, { passive: true });
    });
    msPanelEl = p;
    return p;
}

// Dựng nội dung panel cho ô đang mở.
function msBuildPanel(id) {
    const st = MSEL[id], p = msEnsurePanel();
    p.innerHTML = '<button type="button" class="msel-clear"></button>' +
        st.opts.map(o => '<label class="msel-opt"><input type="checkbox" value="' + escHtml(o[0]) + '"><span>' + escHtml(o[1]) + '</span></label>').join('');
    msSyncPanel();
}

// Nhãn nút đầu panel: ô thường = "Clear all ticks (= All)"; ô defaultAll = "Clear all ticks (= None)", và khi đã bỏ tick hết thì đổi thành "Tick all (= All)".
function msClearBtnText(st) {
    if (!st.defaultAll) return L('Clear all ticks (= All)', 'Bỏ chọn hết (= Tất cả)');
    return st.values.size === 0 ? L('Tick all (= All)', 'Tick hết (= Tất cả)') : L('Clear all ticks (= None)', 'Bỏ chọn hết (= Không có)');
}

// Đồng bộ nhãn nút xóa và trạng thái tick trong panel với dữ liệu của ô đang mở.
function msSyncPanel() {
    if (!msPanelEl || !msOpenId) return;
    const st = MSEL[msOpenId];
    const cb0 = msPanelEl.querySelector('.msel-clear');
    if (cb0) cb0.textContent = msClearBtnText(st);
    msPanelEl.querySelectorAll('input[type="checkbox"]').forEach(cb => { cb.checked = st.values.has(cb.value); });
}

// Đặt vị trí panel (dưới hoặc trên nút tùy chỗ trống) và giữ nó trong màn hình.
function msPosition() {
    if (!msOpenId || !msPanelEl) return;
    const st = MSEL[msOpenId], p = msPanelEl;
    const r = st.btn.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, vh = window.innerHeight, pad = 8;
    p.style.minWidth = Math.max(r.width, 200) + 'px';
    p.style.maxWidth = (vw - 2 * pad) + 'px';
    p.style.maxHeight = '340px';
    const spaceBelow = vh - r.bottom - pad - 4, spaceAbove = r.top - pad - 4;
    let top;
    if (p.offsetHeight > spaceBelow && spaceAbove > spaceBelow) {
        p.style.maxHeight = Math.min(340, spaceAbove) + 'px';
        top = r.top - 4 - p.offsetHeight;
    } else {
        p.style.maxHeight = Math.max(120, Math.min(340, spaceBelow)) + 'px';
        top = r.bottom + 4;
    }
    const w = p.offsetWidth;
    let left = r.left;
    if (left + w > vw - pad) left = vw - pad - w;
    if (left < pad) left = pad;
    p.style.left = left + 'px';
    p.style.top = top + 'px';
}

// Đóng panel đang mở.
function msClose() {
    if (!msOpenId) return;
    const st = MSEL[msOpenId];
    if (st) { st.btn.setAttribute('aria-expanded', 'false'); st.host.classList.remove('open'); }
    if (msPanelEl) msPanelEl.style.display = 'none';
    msOpenId = null;
}

// Mở/đóng panel của một ô (đóng menu tab và ô khác trước).
function msToggle(id) {
    if (msOpenId === id) { msClose(); return; }
    msClose();
    const st = MSEL[id];
    if (!st) return;
    closeAllTabMenus();
    msOpenId = id;
    msBuildPanel(id);
    msPanelEl.style.display = 'block';
    st.btn.setAttribute('aria-expanded', 'true');
    st.host.classList.add('open');
    msPosition();
}

// ----------------------------------------------------------------------
// Đếm điều kiện & khởi tạo các ô
// ----------------------------------------------------------------------

// Số điều kiện của 1 ô dropdown checkbox. Ô defaultAll: tick hết = mặc định (0 điều kiện); không tick gì (= Không có) tính 1 điều kiện.
function msCount(id) {
    const st = MSEL[id], len = msGet(id).length;
    if (!st || !st.defaultAll) return len;
    return len === st.opts.length ? 0 : Math.max(len, 1);
}

// Nạp lại các tùy chọn cố định (tộc, Tier, kiểu đánh, loại sát thương) theo ngôn ngữ hiện tại và vẽ lại nhãn mọi ô.
function refreshStaticMsels() {
    const t = TRANSLATIONS[currentLang];
    const clans = [['Dragon', t.dragonClan], ['Serpent', t.serpentClan], ['Lotus', t.lotusClan], ['Wolf', t.wolfClan]];
    msSetOptions('stickyClanSelect', clans);
    msSetOptions('stickyDisplayClanSelect', clans);
    msSetOptions('stickyTierSelect', [['1', 'Tier 1'], ['2', 'Tier 2'], ['3', 'Tier 3']]);
    msSetOptions('stickyCounterTypeSelect', [['MELEE', t.meleeOnly], ['MISSILE', t.missileOnly], ['SKILL', t.skillOnly]]);
    const dmgOpts = [['cutting', t.cutting], ['blunt', t.blunt], ['piercing', t.piercing], ['explosive', t.explosive], ['magical', t.magical]];
    if (hasFireSupport) dmgOpts.push(['fire', t.fire]);
    msSetOptions('stickyWeaknessDmgSelect', dmgOpts);
    Object.keys(MSEL).forEach(msRender); // đổi ngôn ngữ: vẽ lại nhãn "tất cả" của mọi ô
}

// Khởi tạo mọi ô dropdown checkbox của các tab (đặt mặc định tick đủ 4 tộc cho ô "Display List").
function initMultiSelects() {
    const T = () => TRANSLATIONS[currentLang];
    msInit('stickyClanSelect', () => T().allClans);
    msInit('stickyUnitSelect', () => T().allUnits);
    msInit('stickyTierSelect', () => T().allTiers);
    msInit('stickyCounterTypeSelect', () => T().allAttackTypes);
    msInit('stickyDisplayClanSelect', () => T().allClans, { defaultAll: true, noneLabel: () => T().noneOption });
    msInit('stickyWeaknessDmgSelect', () => T().allDamageTypes);
    msInit('ddFSheet', () => L('-- All Sheets --', '-- Tất cả sheet --'));
    msInit('ddFField', () => L('-- All Fields --', '-- Tất cả trường --'));
    msInit('ddFType', () => L('-- All Types --', '-- Tất cả loại --'));
    msInit('ddFSearchCols', () => L('All columns', 'Tất cả cột'));
    refreshStaticMsels();
    msSet('stickyDisplayClanSelect', CLANS, true); // mặc định: tick cả 4 tộc
}
