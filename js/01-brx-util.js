// ======================================================================
// MODULE: brx-util — Engine: tiện ích
// Thông báo song ngữ, lỗi hai ngôn ngữ, số/cờ và định dạng ô Excel dùng chung cho các module BRX.
// ======================================================================
const BRX = (function () {
    // Thông báo song ngữ: M(en, vi) / BiError(en, vi). toString() và .message trả bản tiếng Việt (giữ tương thích với các bài kiểm tra/công cụ cũ);
    // giao diện chọn bản theo ngôn ngữ đang dùng (hàm bm / bmErr trong module i18n).
    const M = (en, vi) => ({ en, vi, toString() { return vi; } });
    class BiError extends Error { constructor(en, vi) { super(vi); this.en = en; this.vi = vi; } }

    const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    const flag = v => v === 1 || v === true || v === '1' || (typeof v === 'string' && v.trim().toLowerCase() === 'true');
    const round2 = x => Math.round(x * 100) / 100;

    const isEmptyCell = v => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
    const cellStr = v => (v === null || v === undefined ? '' : (typeof v === 'string' ? v.trim() : String(v)));
    const fmtNum = n => String(Math.round(n * 1e6) / 1e6);
    const fmtCell = v => (isEmptyCell(v) ? '' : (typeof v === 'number' ? fmtNum(v) : String(v).trim()));
    return { M, BiError, num, flag, round2, isEmptyCell, cellStr, fmtNum, fmtCell };
})();
