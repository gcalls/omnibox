# Omnibox (shell-mobile)

Ứng dụng di động Omnibox (`co.gcalls.omnibox`) của Gcalls cho Android và iOS, viết bằng React Native. Ứng dụng là lớp vỏ native bọc một WebView chạy softphone web (f-callbox). Lớp vỏ lo phần native: deep link `tel:`/`gcalls:`, danh bạ, âm thanh, CallKit. Từ 1.1.0 không còn thông báo / badge (app chỉ gọi ra, gửi SMS).

## Cấu trúc

```text
.
├── 1config.tar.gpg      # cấu hình + chứng chỉ build đã mã hoá (gpg AES256); bản rõ 1config/ không bao giờ commit
├── docs/                # tài liệu dự án (SECRETS.md: danh mục secret, không chứa giá trị)
├── scripts/             # script CI và store (ci-*.sh, ios-build.sh, ios_*.py, play-*.sh, store-sync-*)
└── src/                 # mã nguồn React Native
    ├── App.tsx
    ├── android/         # project Android (Gradle)
    └── ios/             # project Xcode
```

## Yêu cầu môi trường

| Công cụ | Phiên bản (React Native 0.88, New Architecture) |
| --- | --- |
| Node.js | 24 (`src/.node-version`) |
| JDK | 17 |
| Android SDK | compileSdk 37, targetSdk 36, minSdk 31 (Android 12 → 17), build-tools 37, NDK 27.1 |
| Xcode | 26.x (iOS 26 SDK, bắt buộc để upload App Store); app chạy từ iOS 15.1 |
| CocoaPods | bản cài sẵn trên máy/runner macOS |

## Cài đặt local

1. Xin owner passphrase của bundle cấu hình. Passphrase lưu trong password manager của công ty.
2. Giải mã cấu hình và đặt file vào đúng chỗ:

   ```bash
   export ONECONFIG_GPG_PASSPHRASE='<passphrase>'
   gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
       --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
   bash 1config/cp.sh internal           # Windows: powershell -File 1config\cp.ps1 -Mode internal
   ```

3. Cài dependency và chạy:

   ```bash
   cd src
   npm install
   (cd ios && pod install)                                   # chỉ trên macOS
   npm run android      # hoặc: npm run ios
   ```

Xoá các file cấu hình đã copy vào `src/`: `bash 1config/cp.sh --clean`.

## CI/CD (GitHub Actions)

Workflow [`.github/workflows/shell-mobile.yml`](../.github/workflows/shell-mobile.yml) ở gốc repo omnibox, **không dùng fastlane**. Nguyên tắc: **build một lần trên `dev`**, các khâu sau dùng lại đúng bản build đó.

```
 dev  ──push──►  🔨 build Android (APK + AAB) / iOS (IPA ký App Store), cấu hình 1config production
                 → artifact của lần chạy (giữ 90 ngày)
  │ PR dev → test
 test ─merge─►   ⬇️ tải artifact (không build) → Android: Google Play internal · iOS: TestFlight nội bộ
                 → 🗑️ xoá artifact
  │ PR test → main
 main ─merge─►   📤 không build, không upload → nộp duyệt chính bản đó:
                 Android: production (Google duyệt xong tự phát hành)
                 iOS: App Store Review, AFTER_APPROVAL (Apple duyệt xong tự phát hành)
```

**Luồng nhánh** ([`.github/workflows/branch-flow.yml`](../.github/workflows/branch-flow.yml)):

- Không commit trực tiếp vào `test` và `main`. Mọi thay đổi vào `dev`.
- `test` chỉ nhận PR từ `dev`; `main` chỉ nhận PR từ `test` (check **Nhánh nguồn hợp lệ**).
- PR `dev` → `test` cần check **Bản build dev sẵn sàng**: mỗi nền tảng có thay đổi phải có bản build thành công trên `dev` khớp mã nguồn ([`scripts/ci-find-build.sh`](scripts/ci-find-build.sh) so nội dung file, nên Merge commit / Squash / Rebase đều được). Artifact đã hết hạn → chạy lại workflow trên `dev` (Actions → shell-mobile → Run workflow).
- Ruleset cho `test` và `main` (Settings → Rules → Rulesets): bắt buộc PR, bắt buộc các check trên, chặn push trực tiếp / force push / xoá nhánh.

**Nền tảng được xử lý** (so commit trước và sau mỗi lần push, [`scripts/ci-detect-changes.sh`](scripts/ci-detect-changes.sh)):

| Thay đổi | Nền tảng |
| --- | --- |
| `src/android/**` | Android |
| `src/ios/**`, `scripts/ios-build.sh` | iOS |
| phần còn lại của `src/**` (code dùng chung, kể cả `package.json`), `1config.tar.gpg` | cả hai |
| docs, README… | không |

**Phiên bản** = `"version"` trong `src/package.json`, dạng `x.y.z`:

| Số | Tăng khi |
| --- | --- |
| x | Thay đổi lớn liên quan cả hai hệ điều hành |
| y | Thay đổi nhỏ liên quan cả hai hệ điều hành |
| z | Thay đổi nhỏ của một hệ điều hành |

- Số build iOS = số lần chạy (`run_number`) của lần build trên `dev`. versionCode Android = `x×10000000 + y×100000 + z×1000 + (run_number % 1000)`, nên y và z phải < 100.
- Apple không nhận build mới cho phiên bản đã duyệt/phát hành: sửa tiếp phải tăng phiên bản (job build iOS dừng sớm nếu phiên bản đã đóng).
- Yêu cầu cập nhật (`src/services/appUpdate.js`): store có phiên bản mới hơn (đổi x, y **hoặc** z) → **bắt buộc** cập nhật (Android: In-App Updates toàn màn hình; iOS: hộp thoại chỉ có nút Cập nhật). (Bản ≤ 1.0.6 đã cài chỉ bắt buộc khi x hoặc y đổi.)
- Tên file: `omnibox-{version}.{apk|aab|ipa}`. Không đăng file ra ngoài, không hiện link trong Summary.
- Ghi chú phát hành: thêm mục `## <version>` (có `### vi`, `### en-US`) vào [RELEASE_NOTES.md](RELEASE_NOTES.md) mỗi khi tăng version. CI đưa lên Google Play "Có gì mới", App Store "What's New" và TestFlight "What to Test". Merge vào `main` mà thiếu mục này thì CI dừng.
- App luôn hiện `v<version> (<build>)` ở góc dưới trái và gửi `appVersion`/`appBuild` vào WebView.

**Store:**

- Android: `r0adkll/upload-google-play` (khâu test, track internal) và [`scripts/play-promote.sh`](scripts/play-promote.sh) (khâu main, đưa versionCode sang production), đăng nhập Google Play bằng Workload Identity Federation (`1config/android/wif.env`, bước `google-github-actions/auth` – không có khoá service account). App chưa phát hành lần nào thì release chỉ được là nháp – bấm phát hành bản đầu tiên trên Play Console. Muốn tự phát hành ngay khi Google duyệt: tắt **Xuất bản có quản lý** (Managed publishing) trên Play Console.
- iOS: `apple-actions/import-codesign-certs` (khâu dev), `apple-actions/upload-testflight-build` + [`scripts/ios_testflight.py`](scripts/ios_testflight.py) (khâu test, tester nội bộ không review), [`scripts/ios_submit.py`](scripts/ios_submit.py) (khâu main, nộp App Store Review với `releaseType` = `AFTER_APPROVAL`). Bộ ký trong `1config/ios/` do `1config/appconnect/asc-signing.sh` tạo là bắt buộc.
- `shell-mobile/store.sha256` đổi → merge vào `main` đồng bộ trang store (`scripts/store-sync-android.sh`, `scripts/store_sync_ios.py`).
- iOS 18.2+: Omnibox có thể làm app gọi mặc định (Settings → Apps → Default Apps → Calling) nhờ entitlement `com.apple.developer.calling-app`. App ID phải bật capability **Default Calling App** trên developer.apple.com rồi chạy lại `asc-signing.sh`; profile chưa có thì `scripts/ios-build.sh` tự bỏ entitlement và cảnh báo.
- Secret: `ONECONFIG_GPG_PASSPHRASE` (xem [docs/SECRETS.md](docs/SECRETS.md)). Mọi nhánh dùng `1config/cp.sh production` ([`scripts/ci-1config.sh`](scripts/ci-1config.sh)).

**Firebase** (dự án `omnibox-515602`, React Native Firebase): Analytics, Crashlytics, Performance Monitoring, Remote Config ([`src/services/firebase.ts`](src/services/firebase.ts)). Thu thập dữ liệu tắt mặc định ([`src/firebase.json`](src/firebase.json)), chỉ bật sau khi người dùng đồng ý Điều khoản; không gửi số điện thoại / nội dung cuộc gọi; không dùng IDFA / Advertising ID. Đổi chính sách thu thập → cập nhật `f-callbox/terms`, tăng `TERMS_VERSION` (`components/TermsScreen.tsx`), Data safety (`1config/store/android/data_safety.csv`) và App Privacy (`1config/store/CONSOLE_SETUP.md` B1).

Quản lý từ terminal: `1config/chplay/` (Google Play Developer API), `1config/appconnect/` (App Store Connect API).

## Bảo mật

- Không commit secret, chứng chỉ, khoá hay dữ liệu cá nhân. `.gitignore` đã chặn các mẫu phổ biến, và GitHub push protection được bật.
- Báo lỗ hổng: xem [SECURITY.md](SECURITY.md).

## Giấy phép

Mã nguồn được công bố để tham khảo. Mọi quyền thuộc về chủ sở hữu, xem [LICENSE](LICENSE).
