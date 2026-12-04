# Danh mục secret

File này **không chứa giá trị**, chỉ ghi tên, mục đích, nơi lưu và lịch rotate.

Nơi lưu giá trị thật:

1. **Password manager của công ty**, vault "Gcalls Mobile". Đây là nguồn gốc duy nhất, lưu cả bản sao các file bên dưới và passphrase.
2. **Bundle `1config.tar.gpg`** (gpg AES256, commit trong repo). Giải mã ra thư mục `1config/`, rồi `1config/cp.sh` copy từng file vào `src/`. Xem `1config/README.md`.
3. **GitHub Actions** (repository secrets của omnibox): `ONECONFIG_GPG_PASSPHRASE` (có thể xoá secret `GIST_TOKEN` cũ – CI không còn dùng gist).

## Secret trên GitHub Actions

| Tên | Mục đích | Phạm vi | Rotate gần nhất |
| --- | --- | --- | --- |
| `ONECONFIG_GPG_PASSPHRASE` | Giải mã `shell-mobile/1config.tar.gpg` | repository | — |

## Nội dung bundle `1config`

| File trong `1config/` | Dùng bởi | Chứa | Nhạy cảm |
| --- | --- | --- | --- |
| `env/internal.env`, `env/production.env` | `cp.sh` → `src/.env` (CI luôn dùng `production`) | `BASE_URL` | Thấp |
| `android/omnibox-upload.keystore` + `android/keystore.properties` | `cp.sh` → `src/android/` | Upload key Android `co.gcalls.omnibox` | **Cao** |
| `android/app.env` | CI | `APP_ID` (track do CI quyết định: test → internal, main → production) | Thấp |
| `android/google-services.json`, `ios/GoogleService-Info.plist` | `cp.sh` → `src/android/app/`, `src/ios/Gcalls/` | Cấu hình Firebase `omnibox-515602` (API key giới hạn theo app) | Thấp |
| `android/wif.env` | CI | Workload Identity Federation: `WIF_PROVIDER`, `WIF_SERVICE_ACCOUNT` (không phải bí mật – CI đăng nhập Google Play không cần khoá) | Thấp |
| `android/play-service-account.json` | `chplay/` chạy tay | Khoá `play-publisher@omnibox-515602` – CI không dùng nữa; xoá khi bản app kế tiếp chạy xong qua CI bằng WIF | **Cao** |
| `ios/app.env` | CI, `appconnect/` | `APP_ID`, `APPLE_TEAM_ID`, `ASC_KEY_ID`, `ASC_ISSUER_ID`, `APP_REVIEW_*` | Trung bình |
| `ios/AuthKey.p8` | CI, `appconnect/` | App Store Connect API key (tạo bằng gad.appl6@gcalls.co) | **Cao** |
| `ios/distribution.p12` + `ios/signing.env`, `ios/profiles/*.mobileprovision` | CI | Chứng chỉ Apple Distribution `P8637X889U` (tạo 26/11/2026, hạn 26/11/2027) + profile "Omnibox App Store" (có Default Calling App). Tạo lại bằng `appconnect/asc-signing.sh` | **Cao** |

## Lịch rotate

- Hằng năm, và **ngay lập tức** khi có người rời dự án hoặc nghi ngờ bị lộ.
- Sau khi rotate:
  1. Cập nhật vault, rồi cập nhật file trong `1config/`.
  2. Mã hoá lại bundle và commit `1config.tar.gpg`.
  3. Ghi ngày vào bảng trên.
- Khi rotate `ONECONFIG_GPG_PASSPHRASE`: cập nhật GitHub Environment secret, rồi báo cho các lập trình viên đang có passphrase cũ.
