// Chuẩn hoá số điện thoại trước khi gửi vào callbox – DÙNG CHUNG cho Android và iOS, mọi nguồn số:
//   link tel: (PowerApp, trình duyệt, Danh bạ – Android mở bằng ACTION_VIEW/DIAL/CALL), gcalls://<số>,
//   yêu cầu gọi iOS (app gọi mặc định / lịch sử cuộc gọi / Siri), số đã lưu khi khởi động lạnh.
// Kết quả: chỉ chữ số, giữ "+" ở đầu; đầu số di động Việt Nam 0xx → +84xx (như callbox vẫn nhận trước đây).
//   "tel:0331%20234.567" → "+84331234567"   "tel:0901 234 567" → "0901234567"   "tel:+84 90 123 4567" → "+84901234567"
//   "tel:028 7302 5469" → "02873025469"   "tel:0381234567;ext=12" → "+84381234567"

// Đầu số di động Việt Nam được đổi sang +84 – GIỮ NGUYÊN danh sách App.tsx dùng trước 1.0.5 để callbox nhận đúng
// định dạng như cũ (danh sách này không có 090/091/093/094/096/097/098/086/088/089… – các đầu số đó gửi dạng 0xx).
const VN_MOBILE_PREFIXES = ['032', '033', '034', '035', '036', '037', '038', '039', '070', '079', '077', '076', '078',
  '083', '084', '085', '081', '082', '059'];

export function normalizePhone(raw) {
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  try {
    s = decodeURIComponent(s);
  } catch (e) {
    // chuỗi có % lẻ – giữ nguyên
  }
  s = s.replace(/^(gcalls:\/\/|tel:\/\/|tel:|telprompt:|callto:)/i, '');
  s = s.split(/[;?#]/)[0].trim(); // tham số của URI tel: (;ext=…, ?…)
  const plus = s.replace(/^[\s(]+/, '').startsWith('+'); // "(+84) 90…" vẫn giữ dấu +
  const digits = s.replace(/\D/g, '');
  if (!digits) return '';
  if (plus) return '+' + digits;
  if (VN_MOBILE_PREFIXES.includes(digits.substring(0, 3))) return '+84' + digits.substring(1);
  return digits;
}
