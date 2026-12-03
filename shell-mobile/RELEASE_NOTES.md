# Ghi chú phát hành Omnibox

Hiển thị cho người dùng trên Google Play ("Có gì mới") và App Store ("What's New"), cho tester trên TestFlight
("What to Test"). CI lấy đúng mục `## <version>` khớp `"version"` trong `src/package.json`
(`scripts/release-notes.py`), tự thêm dòng đầu "Phiên bản x.y.z" / "Version x.y.z".

Quy ước:

- Mỗi lần tăng `"version"`, thêm một mục mới **ở trên cùng**, có đủ `### vi` và `### en-US`.
- Viết cho người dùng: ngắn gọn, mỗi dòng một thay đổi, không nói chi tiết kỹ thuật.
- Mỗi ngôn ngữ tối đa khoảng 450 ký tự (Google Play giới hạn 500, đã tính dòng phiên bản).
- Merge vào `main` mà thiếu mục của phiên bản → CI dừng trước khi phát hành.

## 1.1.0

### vi

- Cập nhật Chính sách quyền riêng tư: Omnibox dùng Google Firebase để đo mức độ sử dụng, ghi nhận lỗi và hiệu năng nhằm cải thiện ứng dụng (không thu thập số điện thoại hay nội dung cuộc gọi). Vui lòng đọc và đồng ý lại Điều khoản dịch vụ.
- Gọi qua Internet từ một số điện thoại trên web hoặc ứng dụng khác: số luôn được điền sẵn vào tổng đài, kể cả khi ứng dụng phải đăng nhập lại.
- Bỏ thông báo và số đỏ trên biểu tượng ứng dụng.
- Ổn định và cải thiện hiệu năng.

### en-US

- Updated Privacy Policy: Omnibox uses Google Firebase to measure usage and record crashes and performance so we can improve the app (no phone numbers or call content are collected). Please review and accept the Terms of Service again.
- Calling over the Internet from a number on the web or in another app now always fills the number into the call center.
- Removed notifications and the red badge on the app icon.
- Stability and performance improvements.

## 1.0.7

### vi

- iPhone: khi Omnibox là ứng dụng gọi mặc định, bấm số điện thoại trên web hoặc trong ứng dụng khác sẽ hiện lựa chọn gọi qua Internet hoặc SIM, và số được điền sẵn vào tổng đài.

### en-US

- iPhone: with Omnibox as the default calling app, tapping a phone number on the web or in other apps now asks whether to call over the Internet or with the SIM, and fills the number into the call center.

## 1.0.6

### vi

- Số điện thoại từ liên kết (PowerApp, trình duyệt, danh bạ) được điền vào tổng đài đúng như liên kết, không còn tự đổi sang +84.
- iPhone: khi Omnibox là ứng dụng gọi mặc định, bấm số điện thoại trên web hoặc trong ứng dụng khác sẽ mở Omnibox thay vì tự gọi bằng SIM.

### en-US

- Phone numbers from links (PowerApp, browser, contacts) are now filled into the call center exactly as in the link, without being changed to +84.
- iPhone: with Omnibox as the default calling app, tapping a phone number on the web or in other apps now opens Omnibox instead of calling with the SIM.

## 1.0.5

### vi

- Bấm số điện thoại trong ứng dụng khác hoặc trên web: chọn gọi qua Internet (tổng đài Gcalls) hoặc SIM.
- iPhone: khi Omnibox là ứng dụng gọi mặc định, bấm số điện thoại trong ứng dụng khác hoặc trên web sẽ mở Omnibox để gọi qua tổng đài, không còn tự gọi bằng SIM.
- Số điện thoại từ liên kết (PowerApp, trình duyệt, danh bạ) được nhận đúng trên cả Android và iPhone, kể cả số có khoảng trắng, dấu chấm hay gạch nối.

### en-US

- Tapping a phone number in other apps or on the web: choose to call over the Internet (Gcalls call center) or with your SIM.
- iPhone: with Omnibox as the default calling app, tapping a phone number in other apps or on the web opens Omnibox to call through the call center instead of using the SIM.
- Phone numbers from links (PowerApp, browser, contacts) are now read correctly on both Android and iPhone, including numbers with spaces, dots or dashes.

## 1.0.4

### vi

- Sửa lỗi ứng dụng bị dừng hoặc kẹt màn hình đen khi mở lại từ đa nhiệm.
- Màn hình khởi động mới: chờ tổng đài sẵn sàng rồi mới vào, không còn nháy hay màn đen.
- Lần đầu sử dụng: giải thích lý do trước khi xin quyền micro, thông báo, thiết bị lân cận; hướng dẫn bấm "Cho phép".
- Tự kết nối lại khi mất mạng hoặc trang tổng đài bị gián đoạn.

### en-US

- Fixed the app stopping or getting stuck on a black screen when reopened from recent apps.
- New startup screen: waits until the call center is ready, no more flicker or black screen.
- First launch: explains why microphone, notification and nearby-device permissions are needed and guides you to tap "Allow".
- Reconnects automatically when the network or the call center page is interrupted.

## 1.0.3

### vi

- Lần đầu mở ứng dụng: đọc hết Điều khoản dịch vụ và bấm "Đồng ý" trước khi sử dụng.
- Luôn hiển thị số phiên bản ở góc dưới bên trái màn hình.
- iPhone (iOS 18.2 trở lên): có thể chọn Omnibox làm ứng dụng gọi mặc định.
- Thông báo khi có phiên bản mới; bản nâng cấp lớn yêu cầu cập nhật để tiếp tục sử dụng.

### en-US

- First launch: read the entire Terms of Service and tap "Agree" before using the app.
- The app version is always shown in the bottom-left corner.
- iPhone (iOS 18.2 or later): Omnibox can be your default calling app.
- Notifies you when a new version is available; major upgrades must be installed to continue.

## 1.0.2

### vi

- Luôn hiển thị số phiên bản ở góc dưới bên trái màn hình.
- iPhone (iOS 18.2 trở lên): có thể chọn Omnibox làm ứng dụng gọi mặc định trong Cài đặt → Ứng dụng → Ứng dụng mặc định → Gọi.
- Thông báo khi có phiên bản mới; bản nâng cấp lớn yêu cầu cập nhật để tiếp tục sử dụng.
- Gỡ bỏ thành phần không cần thiết, ứng dụng gọn nhẹ hơn.

### en-US

- The app version is always shown in the bottom-left corner.
- iPhone (iOS 18.2 or later): Omnibox can be your default calling app in Settings → Apps → Default Apps → Calling.
- Notifies you when a new version is available; major upgrades must be installed to continue.
- Removed unused components for a lighter app.

## 1.0.1

### vi

- Hiển thị phiên bản ứng dụng trên màn hình khởi động.
- Thông báo khi có phiên bản mới; bản nâng cấp lớn yêu cầu cập nhật để tiếp tục sử dụng.
- Gỡ bỏ thành phần không cần thiết, ứng dụng gọn nhẹ hơn.

### en-US

- Shows the app version on the startup screen.
- Notifies you when a new version is available; major upgrades must be installed to continue.
- Removed unused components for a lighter app.

## 1.0

### vi

- Phiên bản đầu tiên của Omnibox: gọi điện qua tổng đài Gcalls, đồng bộ danh bạ, hỗ trợ tai nghe Bluetooth.

### en-US

- First release of Omnibox: calls through the Gcalls call center, contact sync, Bluetooth headset support.
