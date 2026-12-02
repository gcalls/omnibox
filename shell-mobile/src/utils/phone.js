// Lấy số điện thoại từ link trước khi gửi vào callbox – DÙNG CHUNG cho Android và iOS, mọi nguồn số:
//   link tel: (PowerApp, trình duyệt, Danh bạ), gcalls://<số>, yêu cầu gọi iOS, số đã lưu khi khởi động lạnh.
// Chỉ bỏ tiền tố "tel:" (và "gcalls://" của chính app), giữ NGUYÊN số như trong link: không bỏ khoảng trắng/dấu,
// không đổi 0xx → +84. Link được mã hoá URL ("%20") nên giải mã về đúng ký tự gốc.
//   "tel:0331234567" → "0331234567"   "tel:0901%20234%20567" → "0901 234 567"   "tel:+84901234567" → "+84901234567"

export function normalizePhone(raw) {
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  try {
    s = decodeURIComponent(s);
  } catch (e) {
    // chuỗi có % lẻ – giữ nguyên
  }
  return s.replace(/^(gcalls:\/\/|tel:\/\/|tel:)/i, '').trim();
}
