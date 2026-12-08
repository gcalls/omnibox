# omnibox – ghi chú cho Claude Code

Monorepo: `shell-mobile/` (app Omnibox, React Native, Android + iOS), `f-callbox/`, `sdk-callpack/`.
Trả lời người dùng bằng tiếng Việt. Commit message theo kiểu repo: `fix(shell-mobile): 1.0.x – …` (tiếng Việt).

## shell-mobile – app Omnibox

- App bọc web app callbox (`BASE_URL` trong `.env`) trong WebView. iOS bundle `co.gcalls.omnibox` (team `5225F8VWUH`),
  Android package `co.gcalls.omnibox`.
- Code ở `shell-mobile/src/`. Tài liệu: `shell-mobile/README.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `docs/SECRETS.md`.

### 1config (bí mật, mã hoá)

- `shell-mobile/1config.tar.gpg` = bundle `1config/` mã hoá AES256 (gpg symmetric). Passphrase nằm trong GitHub secret
  `ONECONFIG_GPG_PASSPHRASE` – **hỏi người dùng**, không ghi vào repo hay memory.
- Giải mã vào thư mục riêng (scratchpad), không giải mã đè vào repo:
  `gpg --batch --pinentry-mode loopback --passphrase '<…>' -d shell-mobile/1config.tar.gpg | tar -x -C <dir>`
- Nội dung: `ios/` (bộ ký: `.p12`, profile "Omnibox App Store", `AuthKey.p8`, `app.env`, `signing.env`),
  `appconnect/` (script App Store Connect API, chỉ cần bash/curl/openssl/python3), `chplay/` (Google Play API),
  `android/`, `env/` (`.env` theo môi trường), `store/` (metadata + ảnh trang store), `cp.sh`.
- `1config/cp.sh <mode>` copy `.env` + keystore vào `src/` (không commit các file đó) và ghi `store.sha256`.
- Truy vấn App Store Connect (chỉ đọc): `bash 1config/appconnect/asc-api.sh GET "/v1/apps/6838357278/appStoreVersions"`,
  `asc-status.sh`. `asc-signing.sh` / `asc-cleanup.sh --apply` **thay đổi** trên Apple – chỉ chạy khi được yêu cầu.
- Không bao giờ in private key, token, mật khẩu ra output.

### Nhánh, CI/CD (`.github/workflows/shell-mobile.yml`)

- `test` → tester nội bộ không review (TestFlight "Omnibox Internal", Play internal testing + Internal App Sharing).
- `main` → tester ngoài có review (TestFlight "Omnibox External" + Beta App Review; Play closed/open testing) và job
  "Chuẩn bị App Store (không nộp)". **CI không bao giờ tự nộp App Store review hay đẩy Play production** – người dùng
  tự bấm Add for Review / promote trên console.
- Luồng: push `test` → chờ CI xanh → PR `test` → `main` (merge kiểu nào cũng được). **Cổng main** so cây file (tree)
  của commit với các commit đã xanh trên `test`; `main` có mã chưa qua `test` sẽ bị chặn. Không commit thẳng lên `main`.
- CI chỉ chạy khi đổi `shell-mobile/**`, workflow, `.github/scripts/**`. `scripts/ci-detect-changes.sh` chọn nền tảng:
  `src/android/**` → Android, `src/ios/**` → iOS, phần còn lại của `src/` hoặc `1config.tar.gpg` → cả hai,
  `store.sha256` → đồng bộ trang store (dòng `*/screenshots` đổi → upload lại ảnh).
- Xem log: `gh run list --workflow shell-mobile.yml`, `gh run view <id> --log-failed`, IPA/APK: `gh run download`.

### Phiên bản

- Một phiên bản chung Android/iOS: `"version"` trong `src/package.json` (+ 2 chỗ đầu `package-lock.json`).
  versionCode = `major×10000000 + minor×100000 + patch×1000 + run%1000` → MINOR, PATCH < 100.
- Apple đóng phiên bản sau khi duyệt/phát hành: không nhận build mới kể cả TestFlight → phải tăng version
  (`scripts/ios_version_open.py` dừng job sớm).
- Mỗi lần tăng version: thêm `## x.y.z` với `### vi` và `### en-US` (≤ ~450 ký tự/ngôn ngữ, viết cho người dùng) ở
  đầu `RELEASE_NOTES.md` (kiểm tra: `python3 -I scripts/release-notes.py --version x.y.z --strict`) và mục trong `CHANGELOG.md`.

### Gọi điện / click-to-call (đã xử lý ở 1.0.5–1.0.6)

- Link `tel:` / `gcalls://` / yêu cầu gọi iOS → hộp chọn Internet (đưa số vào callbox) hoặc SIM
  (`components/CallChooser.tsx`). Số đưa vào callbox **giữ nguyên như link, chỉ bỏ tiền tố `tel:`** (`utils/phone.js`,
  `SceneDelegate.swift`) – không tự đổi sang +84 (người dùng yêu cầu).
- iOS app gọi mặc định (iOS 18.2+): cần entitlement `com.apple.developer.calling-app`, `voip`, CallKit, **và** handler
  `INStartCallIntent` (`Info.plist` `INIntentsSupported` + `UIApplicationSupportsMultipleScenes = true` +
  `AppDelegate.application(_:handlerFor:)` trả `.continueInApp`). Thiếu handler → Safari `tel:` gọi thẳng SIM.
  `NSUserActivity.startCallHandle` trong mã mẫu Apple không phải API thật.
- Người dùng **không muốn** Omnibox hiện trong trang chi tiết Danh bạ (iOS/Android). Code sync danh bạ Android cũ
  (`provider/`, manifest trỏ sai `.contacts.*Service`) đang không hoạt động – để nguyên.
