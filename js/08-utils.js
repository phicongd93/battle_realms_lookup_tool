// ======================================================================
// MODULE: utils — Tiện ích dùng chung
// Hàm DOM/HTML nhỏ và kiểm tra file .xlsx dùng ở nhiều nơi.
// Phụ thuộc: i18n
// ======================================================================

// Giá trị hiện tại của ô <input>/<select> theo id; chuỗi rỗng nếu không có phần tử.
function getVal(id) {
    const el = byId(id);
    return el ? el.value : '';
}

// Thoát ký tự đặc biệt HTML (& < > " ') trước khi chèn chuỗi vào innerHTML.
function escHtml(v) { return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// Tải một chuỗi HTML về máy dưới dạng file (tạo Blob + thẻ <a> tạm).
function downloadText(filename, text) {
    const blob = new Blob([text], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// Dung lượng tối đa cho mỗi file Excel được nạp (MB).
const MAX_XLSX_MB = 15;

// Kiểm tra dung lượng file; trả về hàm sinh thông báo lỗi (theo ngôn ngữ) hoặc null nếu hợp lệ.
function checkXlsxFile(file) {
    if (!file) return null;
    const limit = MAX_XLSX_MB * 1024 * 1024;
    if (file.size > limit) {
        const mb = (file.size / (1024 * 1024)).toFixed(1);
        return () => L(
            `File "${file.name}" is too large (${mb} MB). Maximum allowed is ${MAX_XLSX_MB} MB.`,
            `File "${file.name}" quá lớn (${mb} MB). Giới hạn tối đa là ${MAX_XLSX_MB} MB.`
        );
    }
    return null;
}

// Kiểm tra chữ ký ZIP ("PK\x03\x04") của file .xlsx; trả về hàm sinh thông báo lỗi hoặc null.
async function verifyXlsxHeader(file) {
    if (!file) return null;
    const buf = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    // File .xlsx chuẩn luôn bắt đầu bằng chữ ký ZIP: 0x50 0x4B 0x03 0x04 ("PK..")
    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4B || buf[2] !== 0x03 || buf[3] !== 0x04) {
        return () => L(
            `File "${file.name}" is not a valid .xlsx file (old .xls format or corrupted file).`,
            `File "${file.name}" không phải định dạng .xlsx chuẩn (có thể là file .xls cũ hoặc file bị lỗi).`
        );
    }
    return null;
}

// Chuỗi ngày dạng ddmmyy (vd 071226) dùng đặt tên mảng dữ liệu / file xuất.
function ddmmyy(d) {
    const p = n => String(n).padStart(2, '0');
    return p(d.getDate()) + p(d.getMonth() + 1) + p(d.getFullYear() % 100);
}

// Lỗi đọc file do file đã bị sửa/di chuyển sau khi chọn (trình duyệt chặn đọc lại).
function isFileUnreadableError(e) {
    return !!e && (e.name === 'NotReadableError' || /could not be read|permission/i.test(e.message || ''));
}

// Rút gọn document.getElementById.
function byId(id) { return document.getElementById(id); }
