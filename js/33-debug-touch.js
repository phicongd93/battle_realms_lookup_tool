// ======================================================================
// MODULE: debug-touch — Chẩn đoán cảm ứng
// Bật/tắt bảng ghi nhật ký chạm/vuốt/cuộn trên màn hình để kiểm tra lỗi trên thiết bị thật.
// ======================================================================
// Bật/tắt: chạm 5 lần liên tiếp (trong 3 giây) vào dòng phiên bản ở chân trang, hoặc thêm #dbg vào địa chỉ trang.
// Hiện bảng chữ xanh (không bắt chạm) ở ĐẦU màn hình, ghi các sự kiện touch/pointer/scroll/click gần nhất. Không ảnh hưởng hành vi khi tắt.
function initDebugTouch() {
    let panel = null, lines = [], t0 = 0, on = false, scrollAcc = null, moveCount = 0;
    const MAXL = 26;
    const nm = el => { if (!el || !el.tagName) return '?'; return el.id ? '#' + el.id : (el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '')); };
    const log = s => {
        if (!on) return;
        lines.push((Math.round(performance.now() - t0) + '').padStart(6) + ' ' + s);
        if (lines.length > MAXL) lines.shift();
        panel.textContent = lines.join('\n');
    };
    const sy = () => Math.round(window.scrollY);
    const since = () => (typeof lastPageScrollTs === 'number' ? Math.round(performance.now() - lastPageScrollTs) : -1);
    // Ghi các sự kiện touchstart/touchmove/touchend/touchcancel.
    function onTouch(e) {
        const t = (e.changedTouches && e.changedTouches[0]) || {};
        if (e.type === 'touchstart') {
            moveCount = 0;
            const bar = byId('stickyFilterBar');
            const br = bar ? bar.getBoundingClientRect() : { top: 0, bottom: 0 }, vv = window.visualViewport;
            log('BAR top=' + Math.round(br.top) + ' bot=' + Math.round(br.bottom) + ' ih=' + innerHeight + ' vvH=' + (vv ? Math.round(vv.height) : '?') + ' vvTop=' + (vv ? Math.round(vv.offsetTop) : '?'));
            log('TS ' + nm(e.target) + ' n=' + e.touches.length + ' cancel=' + e.cancelable + ' y=' + Math.round(t.clientY) + ' sy=' + sy() + ' sinceScroll=' + since() + 'ms'
                + ' ta=' + (bar ? getComputedStyle(bar).touchAction : '?') + ' coll=' + (typeof isStickyCollapsed !== 'undefined' ? isStickyCollapsed : '?') + ' compact=' + (typeof settingsCompact !== 'undefined' ? settingsCompact : '?'));
        } else if (e.type === 'touchmove') {
            moveCount++;
            if (moveCount <= 3) log('TM#' + moveCount + ' cancel=' + e.cancelable + ' y=' + Math.round(t.clientY) + ' sy=' + sy() + ' prevented=' + e.defaultPrevented);
        } else {
            log(e.type.toUpperCase().slice(0, 6) + ' moves=' + moveCount + ' y=' + Math.round(t.clientY) + ' sy=' + sy() + ' coll=' + (typeof isStickyCollapsed !== 'undefined' ? isStickyCollapsed : '?'));
        }
    }
    // Ghi sự kiện pointer (bỏ qua pointermove).
    function onPointer(e) {
        if (e.type === 'pointermove') return;
        log('P:' + e.type.replace('pointer', '') + ' ' + e.pointerType + ' ' + nm(e.target) + ' y=' + Math.round(e.clientY));
    }
    // Gom các sự kiện cuộn liên tiếp thành một dòng nhật ký.
    function onScroll() {
        const now = performance.now();
        if (!scrollAcc || now - scrollAcc.t > 120) { if (scrollAcc) log('SCROLL x' + scrollAcc.n + ' ' + scrollAcc.y0 + '->' + sy() + ' (' + Math.round(now - scrollAcc.t0) + 'ms)'); scrollAcc = { t: now, t0: now, n: 0, y0: sy() }; }
        scrollAcc.n++; scrollAcc.t = now;
    }
    // Ghi sự kiện click.
    function onClick(e) { log('CLICK ' + nm(e.target)); }
    // Bật bảng chẩn đoán và gắn bộ lắng nghe.
    function enable() {
        if (on) return;
        panel = document.createElement('pre');
        panel.style.cssText = 'position:fixed;top:0;left:0;right:0;margin:0;padding:4px 6px;max-height:48vh;overflow:hidden;z-index:5000;pointer-events:none;background:rgba(0,0,0,.82);color:#7CFC7C;font:10px/1.25 monospace;white-space:pre-wrap;word-break:break-all;';
        document.body.appendChild(panel);
        on = true; t0 = performance.now(); lines = [];
        ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(ty => window.addEventListener(ty, onTouch, { capture: true, passive: true }));
        ['pointerdown', 'pointerup', 'pointercancel'].forEach(ty => window.addEventListener(ty, onPointer, { capture: true, passive: true }));
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('click', onClick, true);
        log('DEBUG ON  ua=' + navigator.userAgent.replace(/^Mozilla\/5.0 /, '').slice(0, 80) + ' vw=' + innerWidth + 'x' + innerHeight);
    }
    // Tắt bảng chẩn đoán và gỡ bộ lắng nghe.
    function disable() {
        if (!on) return;
        on = false;
        ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(ty => window.removeEventListener(ty, onTouch, true));
        ['pointerdown', 'pointerup', 'pointercancel'].forEach(ty => window.removeEventListener(ty, onPointer, true));
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('click', onClick, true);
        if (panel) panel.remove();
        panel = null;
    }
    window.brDebugTouch = { enable, disable, toggle: () => (on ? disable() : enable()), isOn: () => on };
    // 5 lần chạm vào dòng phiên bản ở chân trang
    let taps = [];
    document.addEventListener('click', e => {
        if (!e.target.closest || !e.target.closest('footer > div:first-child')) return;
        const n = Date.now();
        taps = taps.filter(x => n - x < 3000); taps.push(n);
        if (taps.length >= 5) { taps = []; window.brDebugTouch.toggle(); }
    });
    if (/[#&]dbg\b/.test(location.hash)) enable();
}
