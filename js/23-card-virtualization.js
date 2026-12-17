// ======================================================================
// MODULE: card-virtualization — Ảo hóa thẻ kết quả
// Chỉ dựng nội dung thẻ khi nằm trong vùng nhìn thấy (viewport).
// ======================================================================

// Quản lý IntersectionObserver theo từng container (dùng chung cho Tab 1 và Tab 2): theo dõi vùng nhìn thấy của từng danh sách thẻ.
const cardObservers = new WeakMap();

// Chiều rộng cửa sổ lần dựng ảo hóa trước (để dựng lại khi đổi chiều rộng).
let cardLastWidth = window.innerWidth;

// Ảo hóa danh sách thẻ (chỉ khi > 3 thẻ và trình duyệt hỗ trợ content-visibility): thẻ ngoài vùng nhìn thấy được ẩn nội dung và chỉ dựng lại khi tới gần.
function setupCardVirtualization(container = resultOutput) {
    if (!container) return;
    const prevObs = cardObservers.get(container);
    if (prevObs) { prevObs.disconnect(); cardObservers.delete(container); }

    const cards = container.querySelectorAll('.target-card');
    if (cards.length <= 3 || !('IntersectionObserver' in window) ||
        !(window.CSS && CSS.supports && CSS.supports('content-visibility', 'hidden'))) return;

    const obs = new IntersectionObserver(entries => {
        const toShow = [];
        const toHide = [];

        // Pha 1: Chỉ ĐỌC kích thước (không sửa DOM để tránh Layout Thrashing)
        entries.forEach(en => {
            const r = en.boundingClientRect;
            if (r.width === 0 && r.height === 0) return;
            const card = en.target;
            const isOff = card.classList.contains('cv-off');

            if (en.isIntersecting && isOff) {
                const oldRect = card.getBoundingClientRect();
                toShow.push({ card, oldH: oldRect.height, oldBottom: oldRect.bottom });
            } else if (!en.isIntersecting && !isOff) {
                const h = card.getBoundingClientRect().height;
                const cs = getComputedStyle(card);
                const extra = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) +
                              (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
                toHide.push({ card, innerH: h > extra ? (h - extra) + 'px' : '' });
            }
        });

        // Pha 2: Thực hiện GHI DOM hàng loạt
        toHide.forEach(({ card, innerH }) => {
            if (innerH) card.style.containIntrinsicHeight = innerH;
            card.classList.add('cv-off');
        });

        let scrollDelta = 0;
        toShow.forEach(item => {
            item.card.classList.remove('cv-off');
        });
        if (!window.cardScrollLock && toShow.length) {
            toShow.forEach(item => {
                if (item.oldBottom <= 0) {
                    const newH = item.card.getBoundingClientRect().height;
                    if (Math.abs(newH - item.oldH) > 0.5) scrollDelta += (newH - item.oldH);
                }
            });
            if (Math.abs(scrollDelta) > 0.5) {
                suppressScrollCollapse();
                window.scrollBy(0, scrollDelta);
            }
        }
    }, { rootMargin: '1500px 0px' });

    cards.forEach((card, i) => {
        if (i >= 3) card.classList.add('cv-off'); // 3 thẻ đầu luôn dựng sẵn
        obs.observe(card);
    });
    cardObservers.set(container, obs);
}

// Khóa tạm thời cờ cuộn thẻ (window.cardScrollLock) trong ms mili-giây: trong lúc cuộn do chương trình gây ra thì không tự bù vị trí cuộn (window.scrollBy) khi thẻ đổi chiều cao.
function lockCardScroll(ms) {
    window.cardScrollLock = true;
    setTimeout(() => { window.cardScrollLock = false; }, ms);
}
