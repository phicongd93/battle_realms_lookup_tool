// ======================================================================
// MODULE: ui-state — Trạng thái giao diện
// Biến trạng thái dùng chung: tab đang mở, thanh sticky, các cài đặt.
// ======================================================================

// ----------------------------------------------------------------------
// Tab và thanh sticky
// ----------------------------------------------------------------------

// Id nội dung của tab đang mở.
let activeTabId = 'tabLookup';

// Danh sách tab của ứng dụng: id nội dung, khóa dịch nhãn, hộp hướng dẫn và callback khi mở tab.
// Thêm tab mới: thêm 1 dòng ở đây (+ khối nội dung, bộ lọc, hộp hướng dẫn và chuỗi dịch tương ứng).
const TAB_REGISTRY = [
    { id: 'tabLookup',   labelKey: 'tabLookup',   pillKey: 'pillCounter',    ruleId: 'rulesLookup',   onShow: null },
    { id: 'tabWeakness', labelKey: 'tabWeakness', pillKey: 'pillResistance', ruleId: 'rulesWeakness', onShow: null },
    { id: 'tabCompare',  labelKey: 'tabCompare',  pillKey: 'pillCompare',    ruleId: 'rulesCompare',  onShow: null },
    { id: 'tabDbDiff',   labelKey: 'tabDbDiff',   pillKey: 'pillDbDiff',     ruleId: 'rulesDbDiff',   onShow: null }
];

// Các cụm tab (menu + dãy tab gần đây). Mỗi cụm lưu thứ tự hiển thị ở c.order và luôn đồng bộ khi chuyển tab (xem module tabs).
const tabClusters = [];

// Tab cuối chỉ được hiện một phần khi phần nhìn thấy >= ngưỡng này (tránh vệt mảnh vô nghĩa).
const MIN_PARTIAL_TAB_PX = 12;

// Cờ: đã có một lần dàn lại cụm tab đang chờ khung hình kế.
let clusterLayoutQueued = false;

// Trạng thái ẩn/hiện cụm tab pill trên thanh sticky ở lần kiểm tra trước (để chỉ dàn lại khi thay đổi).
let lastPillsHidden = true;

// Thanh sticky đang thu gọn? Mặc định thu gọn khi mới tải trang.
let isStickyCollapsed = true;

// Vị trí cuộn của lần xử lý cuộn trước (để biết hướng cuộn).
let lastScrollY = window.scrollY;

// Cụm tab chính trên đầu trang còn nhìn thấy được (chưa bị thanh sticky che).
let isMainTabNavVisible = true;

// ----------------------------------------------------------------------
// Cài đặt người dùng
// ----------------------------------------------------------------------

// Cài đặt: tự mở thanh sticky khi chuyển tab (ngoại trừ tab Database Diff: không tự mở và sẽ tự đóng nếu thanh đang mở, trừ khi đang ghim).
let settingsAutoOpen = true;

// Cài đặt: ẩn hộp hướng dẫn của mọi tab.
let settingsHideHelp = false;

// Cài đặt: ẩn chú thích (nút (i) kèm tooltip Hệ số giáp, tooltip nhãn Tier, tooltip thẻ đơn vị counter).
let settingsHideTips = false;

// Cài đặt: tự cuộn tới đầu kết quả khi đổi bộ lọc.
let settingsAutoScroll = true;

// Cài đặt: nút Back to top cuộn thẳng lên đầu trang (không dừng ở các vị trí neo).
let settingsNoStepScroll = false;

// Cài đặt: tắt hiệu ứng thanh sticky (bỏ transition padding/nền và hiệu ứng kính mờ backdrop-filter; khi vuốt sẽ đóng/mở ngay tại ngưỡng).
let settingsNoSmooth = false;

// Cài đặt: khóa tải lại trang (chặn vuốt xuống ở đầu trang làm trình duyệt tải lại, qua overscroll-behavior). Mặc định BẬT.
let settingsLockReload = true;

// Cài đặt: chế độ màn hình nhỏ (thanh sticky xuống đáy, ẩn vùng đầu trang, Data/Theme/Ngôn ngữ chuyển vào menu cài đặt).
let settingsCompact = false;

// Cài đặt: làm nổi bật thông số chưa có màu (tab 1-3). Mặc định tắt.
let settingsHighlight = false;

// Cài đặt: chống chạm nhầm (chỉ có hiệu lực ở chế độ màn hình nhỏ).
let settingsAntiMis = true;

// Nút ghim: giữ thanh sticky luôn mở (không lưu qua lần tải lại).
let stickyHoldOpen = false;

// Chống chạm nhầm đang có hiệu lực: chỉ khi bật chế độ màn hình nhỏ VÀ tick checkbox (mặc định tick).
function antiMisActive() { return settingsCompact && settingsAntiMis; }

// Mốc thời gian (ms) trước đó thì bỏ qua việc tự thu gọn thanh sticky / đóng dropdown do cuộn trang.
let ignoreScrollCollapseUntil = 0;
