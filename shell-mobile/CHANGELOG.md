# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/). Phiên bản theo [SemVer](https://semver.org/lang/vi/).

## [Unreleased]

### 1.1.0

- Firebase (React Native Firebase 27.2.0, dự án `omnibox-515602`): **Analytics**, **Crashlytics**, **Performance Monitoring**, **Remote Config** cho cả iOS và Android.
  - Quyền riêng tư: `src/firebase.json` tắt mọi thu thập mặc định; `services/firebase.ts` chỉ bật sau khi người dùng đồng ý Điều khoản (`components/Boot.tsx`). `TERMS_VERSION` → `2026-12-03` để mọi người đồng ý lại chính sách mới (`f-callbox/terms/docs/privacy-policy.html` bổ sung Firebase). Không dùng IDFA / Advertising ID (`$RNFirebaseAnalyticsWithoutAdIdSupport`, `google_analytics_adid_collection_enabled = false`). Không gửi số điện thoại hay nội dung cuộc gọi.
  - Sự kiện: `terms_accepted`, `call_request`, `call_choice` (`method` = internet / sim / cancel), `callbox_load_error`; màn hình `permissions` / `terms` / `main`; trace `callbox_first_load`; lỗi không văng app (WebView không tải được, tiến trình WebView bị dừng) → Crashlytics non-fatal.
  - Remote Config `call_chooser_enabled` (mặc định `true`): tắt thì link `tel:` chuyển thẳng số vào callbox.
  - Native: Android Gradle `google-services` 4.5.0, `firebase-crashlytics-gradle` 3.0.8, `perf-plugin` 2.0.2; iOS `use_frameworks! :linkage => :dynamic` (RNFB 27 dùng Firebase Apple SDK qua Swift Package Manager), `FirebaseApp.configure()` trong `AppDelegate`, `GoogleService-Info.plist` trong Copy Bundle Resources; `scripts/ios-build.sh` tải dSYM lên Crashlytics.
  - `1config`: `android/google-services.json`, `ios/GoogleService-Info.plist` (`cp.sh` copy vào `src/`, `.gitignore` chặn); Data safety (Google Play) thêm Tương tác ứng dụng, Nhật ký sự cố, Chẩn đoán, ID thiết bị; `CONSOLE_SETUP.md` B1 (App Privacy) bổ sung loại dữ liệu tương ứng.
- **Gửi số vào callbox khi chọn "Gọi qua Internet"** (Android lúc được lúc không, iOS luôn mất): Omnibox luôn mở lạnh, `postMessage` một lần (lúc chọn và lúc `onLoad`) rơi vào lúc callbox còn tải / đăng nhập lại Keycloak / SPA chưa gắn listener. Nay `App.tsx` giữ số trong hàng đợi, gửi lại mỗi 1 giây khi WebView đang ở trang callbox (bỏ qua trang đăng nhập; chờ tới trang callbox tối đa 3 phút, gửi trong 45 giây kể từ lúc tới), đặt `window.__OMNIBOX_PENDING_CALL__` (cả `injectedJavaScriptBeforeContentLoaded`) để SPA tự đọc khi khởi động. Dừng khi callbox xác nhận `ReactNativeWebView.postMessage({type:'PHONE_RECEIVED'})`, người dùng chạm vào callbox (sau 3 giây đầu) hoặc hết giờ. Analytics `phone_delivery` (`result` = ack / touch / timeout).
- **Bỏ thông báo và badge** (app chỉ gọi ra, gửi SMS): gỡ `@notifee/react-native`, `services/pushNotification.js`, kênh "Gcalls", quyền thông báo ở màn cấp quyền (`services/permissions.ts`), `POST_NOTIFICATIONS` (Android), `remote-notification` + `aps-environment` (iOS); callbox gửi `reactNativeLocalPush` thì bỏ qua. Người dùng nâng cấp: mỗi lần mở app xoá thông báo cũ + kênh "Gcalls" (`MainActivity.onResume`) / thông báo cũ + badge về 0 (`SceneDelegate.sceneDidBecomeActive`).
- 1.1.0: thay đổi cả hai hệ điều hành → tăng y (mọi bản ≥ 1.0.7 bắt buộc cập nhật).

### 1.0.7

- iOS: 1.0.6 mở được Omnibox từ link `tel:` (app gọi mặc định) nhưng không hiện hộp chọn Internet/SIM và callbox không nhận số. `SceneDelegate` gửi `gcalls://<số>` bằng `RCTLinkingManager.application(_:open:options:)`, mà app có `UISceneConfigurations` nên React Native 0.88 coi là scene app và hàm này trả `NO`, không phát sự kiện `url` cho JS:
  - `SceneDelegate`: phát thẳng `RCTOpenURLNotification` (cơ chế `postNotificationWithURL` của `RCTLinkingManager`); activity không có số thì dùng số handler đã lưu.
  - `AppDelegate` (`StartCallIntentHandler.handle`): lưu số vào `pendingCall`/`phoneNumber` ngay khi nhận `INStartCallIntent`.
  - `App.tsx`: đọc lại `pendingCall` mỗi lần app trở lại `active` (trước đây chỉ đọc một lần lúc dựng màn hình).
- Yêu cầu cập nhật (`services/appUpdate.js`): mọi phiên bản mới hơn (đổi major, minor hoặc patch) đều bắt buộc cập nhật.
- Phiên bản `x.y.z`: x = thay đổi lớn cả hai hệ điều hành, y = thay đổi nhỏ cả hai hệ điều hành, z = thay đổi nhỏ của một hệ điều hành.
- CI/CD: build một lần trên `dev` (cấu hình production, artifact GitHub Actions) → merge `test`: tải artifact, upload Google Play internal / TestFlight nội bộ rồi xoá artifact → merge `main`: nộp duyệt chính bản đó (Google Play production; App Store Review `AFTER_APPROVAL`), tự phát hành khi duyệt xong. `test` chỉ nhận PR từ `dev`, `main` chỉ nhận PR từ `test` (`branch-flow.yml`). Bỏ gist (`publish-to-gist.sh`, secret `GIST_TOKEN`), iOS Ad Hoc, Google Play alpha/beta + Internal App Sharing, TestFlight nhóm ngoài + Beta App Review, bảng link trong Summary; tên file `omnibox-{version}` (không kèm tên nhánh).
- Dọn app cũ `co.gcalls.shell` (đã gỡ trên cả App Store và Google Play): bundle `1config.tar.gpg` mã hoá lại, bỏ `archive/co.gcalls.shell/` (`google-services.json`, service account `firebase-app-distribution@` / `play-publisher@mobile-dev-13d1a`, upload keystore cũ, `fastlane.env`) và `prompt.md` (thiết lập Google Cloud `mobile-dev-13d1a`); `chplay/` mặc định `co.gcalls.omnibox`; `android/app.env` bỏ `PLAY_TRACK_*`, `PLAY_UPLOAD`. Repo: xoá `note.md`, `.gitlab-ci.yml` (pipeline GitLab cũ dùng fastlane + Firebase App Distribution), `res/xml/account_type.xml` (không dùng, account type `co.gcalls.shell`).

### 1.0.6

- Số từ link `tel:` / `gcalls://` / yêu cầu gọi iOS chỉ bỏ tiền tố `tel:` (`gcalls://`), giữ nguyên số như trong link (`src/utils/phone.js`, `SceneDelegate`): không bỏ khoảng trắng/dấu, không đổi đầu số `0xx` → `+84`. 1.0.5 tự thêm `+84` nên callbox nhận số khác với link; trước 1.0.5 link `tel:` không bị thêm `+84` nhưng callbox nhận cả chữ `tel:`. Gọi bằng SIM (`CallChooser`) chỉ giữ chữ số và `+*#` khi tạo URL gọi.
- iOS: 1.0.5 là app gọi mặc định nhưng bấm `tel:` trong Safari vẫn gọi bằng SIM, Omnibox không mở. iOS cần app xác nhận `INStartCallIntent` trước khi mở app, mà app chưa có handler:
  - `Info.plist`: `INIntentsSupported` = `INStartCallIntent`; `UIApplicationSupportsMultipleScenes` = `true` (Apple chỉ gọi `application(_:handlerFor:)` khi app hỗ trợ nhiều scene).
  - `AppDelegate`: `application(_:handlerFor:)` trả `StartCallIntentHandler` (`.continueInApp`) → iOS mở app với `NSUserActivity` → `SceneDelegate` hiện hộp chọn Internet/SIM như 1.0.5.
  - `AppDelegate`: tạo `CXProvider` (`CallKitManager`, `supportedHandleTypes = .phoneNumber`) khi khởi động; trước đây chỉ tạo khi JS dùng `CallKitModule` – JS không dùng.
- 1.0.6 vì Apple đã phát hành 1.0.5 (không nhận build mới). Android dùng cùng phiên bản.

### 1.0.5

- Click-to-call (link `tel:` / yêu cầu gọi từ PowerApp, trình duyệt, Danh bạ): hộp chọn **Internet** (chuyển số vào callbox, người dùng tự bấm gọi) hoặc **SIM** (iOS `telephony:`; Android `TelecomManager.placeCall` qua `SimCallModule`, quyền `CALL_PHONE` xin kèm lớp phủ mũi tên, không có quyền thì mở trình quay số). Mở Omnibox bình thường không hiện hộp chọn. Yêu cầu mới đánh dấu bằng `pendingCall` (iOS `SceneDelegate`) để không lẫn với số đã lưu.
- Chuẩn hoá số điện thoại dùng chung Android/iOS (`src/utils/phone.js`): bỏ `tel:`/`gcalls://`, giải mã `%20`, bỏ tham số `;ext=`, chỉ giữ chữ số và `+` đầu; đầu số di động trong danh sách cũ → `+84`. Áp dụng cho link `tel:` (Android `ACTION_VIEW`/`ACTION_DIAL` từ PowerApp, trình duyệt – trước đây callbox nhận nguyên `tel:0901%20…`), `gcalls://`, yêu cầu gọi iOS và số đã lưu khi khởi động lạnh.
- iOS: `NSUserActivityTypes` (`INStartCallIntent`, `INStartAudioCallIntent`) để app gọi mặc định nhận được cuộc gọi (chuyển từ build 1.0.4 ad9a653).

### 1.0.4

- iOS (build mới, cùng phiên bản 1.0.4): Omnibox là app gọi mặc định nhưng bấm `tel:` (PowerApp, Safari, Danh bạ) vẫn gọi bằng SIM – thiếu `NSUserActivityTypes` (`INStartCallIntent`, `INStartAudioCallIntent`) trong `Info.plist` nên iOS không giao yêu cầu gọi cho app. Đã khai báo; `SceneDelegate` chuẩn hoá số (bỏ `tel:`, khoảng trắng, dấu chấm/gạch) trước khi chuyển vào callbox, bỏ đoạn đọc `startCallHandle` (không phải API của Apple).
- UAT-01 (văng / màn đen khi mở lại từ đa nhiệm):
  - `gAppStateModule.js` gọi `webViewRef.current.injectJavaScript` khi WebView chưa có → lỗi JS không bắt làm app dừng; mọi lời gọi WebView giờ kiểm tra null.
  - `MainActivity`: `super.onCreate(null)` (không khôi phục trạng thái view sau khi Android đóng tiến trình); bỏ xin `BLUETOOTH_CONNECT` mỗi lần `onStart` (trùng requestCode với PermissionsAndroid → kết quả quyền trả nhầm, yêu cầu quyền treo).
  - WebView: tiến trình render (Android) bị dừng → dựng lại; tiến trình nội dung (iOS) bị dừng → tải lại; lỗi tải → màn lỗi có nút Thử lại.
  - Không còn 4 yêu cầu quyền chạy chồng lúc khởi động.
  - Màn khởi động native tím (Android `windowBackground` + Splash Screen API, iOS LaunchScreen) – trước đây đen (DayNight) / trắng.
  - `components/Boot.tsx`: màn khởi động → cấp quyền (lần đầu) → Điều khoản (lần đầu) → callbox; màn khởi động giữ tới khi trang kế tiếp tải xong (tối đa 20 giây).
- UAT-02: màn giải thích quyền (micro, thông báo, thiết bị lân cận/Bluetooth) trước khi xin; lớp phủ tím mờ + mũi tên ngoằn ngoèo chỉ nút cho phép mỗi khi hộp thoại quyền hiện (`services/permissions.ts`, `components/PermissionOverlay.tsx`). iOS: xin micro qua `LocalStorageIosModule.requestMicrophone`.

### 1.0.3

- Lần đầu mở app sau khi cài: bắt buộc cuộn đọc hết Điều khoản dịch vụ (https://terms.gcalls.co/terms/terms-of-service, máy tiếng Việt dùng bản /vi/) mới hiện nút "Đồng ý"; đồng ý một lần (lưu `termsAcceptedVersion`) rồi vào callbox (`components/TermsGate.tsx`, bọc ở `index.js`).

### 1.0.2

- Nhãn phiên bản luôn hiện ở góc dưới trái, đè lên callbox.
- Kênh iOS Ad Hoc: `1config/appconnect/asc-device.sh` (đăng ký iPhone), `scripts/ios_adhoc_profile.py` (profile "Omnibox Ad Hoc"), `ios-build.sh` xuất `*-adhoc.ipa` + manifest, `publish-to-gist.sh` thay `{{RAW}}` và in link `itms-services`.
- Nhánh `dev`: build + đăng gist, không lên store.

### 1.0.1

- Bỏ hoàn toàn Firebase: xoá `google-services.json`, `GoogleService-Info.plist`, `firebase-service-account.json`, biến `FIREBASE_*` và bước Firebase App Distribution trong CI (app không dùng SDK Firebase nào). App chỉ phụ thuộc `callbox.gcalls.co`.
- iOS 18.2+: thêm entitlement `com.apple.developer.calling-app` để Omnibox xuất hiện trong Settings → Apps → Default Apps → Calling; `SceneDelegate` nhận số cần gọi qua `startCallHandle` (ngoài `INStartCallIntent`).
- CI: nhánh `test` → Google Play internal + open testing (beta) và TestFlight (tester nội bộ + nhóm "Omnibox External" qua Beta App Review); nhánh `main` → Google Play production + nộp App Store Review. Chỉ phát hành nền tảng có code thay đổi. Bỏ trigger tag `v*`; phiên bản lấy từ `src/package.json`; versionCode Android mã hoá major/minor/patch.
- Ghi chú phát hành theo phiên bản (`RELEASE_NOTES.md`, `scripts/release-notes.py`): CI đưa lên Google Play "Có gì mới", App Store "What's New", TestFlight "What to Test" kèm dòng "Phiên bản x.y.z". Job đồng bộ store dùng phiên bản từ `package.json` (trước đây mặc định 1.0).
- Hiện phiên bản `Omnibox <version> (<build>)` khi khởi động; yêu cầu cập nhật khi store có bản mới (bắt buộc nếu đổi major/minor, nhắc nếu chỉ đổi patch) – Android dùng Google Play In-App Updates (`com.google.android.play:app-update`), iOS dùng iTunes Lookup API.

### Bảo mật

- Gỡ khỏi repo: chứng chỉ, provisioning profile, dSYM, `google-services.json`, thông tin App Review và danh sách tester. Các file này chuyển vào bundle cấu hình `1config` (mã hoá gpg).
- fastlane (Android/iOS), `Matchfile` và cấu hình ký Android chuyển sang đọc file `.env`, `keystore.properties` và `fastlane/secure/*`, do `1config/cp.sh`/`cp.ps1` copy từ bundle `1config` vào. GitHub Actions chỉ cần 1 secret: `ONECONFIG_GPG_PASSPHRASE`.
- Xác thực App Store Connect chuyển sang API key, không dùng Apple ID cá nhân.
- Pipeline GitLab: xoá các lệnh in secret ra log, đánh dấu deprecated.

### Thay đổi

- Nâng React Native 0.71.7 → 0.88.1 (React 19, New Architecture, Node 24). Android dựng lại từ template (Kotlin, AGP/Gradle 9.4; minSdk 31, targetSdk 36, compileSdk 37); iOS dựng lại (AppDelegate/SceneDelegate Swift, iOS 15.1+, Xcode 26). Thông báo local dùng Notifee, keep-awake dùng @sayem314/react-native-keep-awake; bỏ thư viện không dùng/ngừng phát triển.
- Gọi điện: chỉ nhận link `tel:`/`gcalls:` (iOS: `gcalls:` và cuộc gọi từ danh bạ/Siri); bỏ prompt trình gọi mặc định và quyền Play hạn chế `PROCESS_OUTGOING_CALLS`, `CALL_REDIRECTION`.

- App đổi thành **Omnibox** (`co.gcalls.omnibox`, Android versionCode theo lần chạy CI, iOS 1.0): Firebase/Google Cloud project mới `omnibox-515602`, upload keystore và service account mới; bộ cũ của `co.gcalls.shell` chuyển vào `1config/archive/`. Authority/account type Android suy ra từ `applicationId` để cài song song với app cũ.
- Bỏ fastlane (Fastfile, Matchfile, Gemfile). CI phát hành bằng Marketplace actions: Firebase App Distribution, Google Play, TestFlight. Thêm `1config/chplay/` và `1config/appconnect/` để quản lý Google Play / App Store Connect qua API.
- iOS: Release ký thủ công với profile "Omnibox App Store", entitlements riêng `GcallsRelease.entitlements` (push production); xoá bitcode Hermes trong Podfile.

- CI/CD GitHub Actions `.github/workflows/shell-mobile.yml` (gốc omnibox, không dùng fastlane): build Android/iOS khi merge vào `main`/`test` có thay đổi tương ứng trong `shell-mobile/`, đăng file lên gist "omnibox builds". `.github/` chuyển lên gốc monorepo.
- Tên file build: `{branch}-{version}.{apk|aab|ipa}` (Gradle, fastlane, `scripts/ios-build-unsigned.sh`).
- Gradle wrapper về 7.5.1 (khớp AGP 7.3.1 / RN 0.71); thêm `react-native-dotenv` vào devDependencies; commit `package-lock.json`.
- Vá URL tải boost (jfrog đã ngừng) bằng `patch-package`; Podfile thêm cờ cho Xcode 15+.
- `1config`: `BASE_URL` = `https://callbox.gcalls.co` (internal + production); `keystore.properties` tạm ký bằng `debug.keystore`.

- `.gitignore` gộp về gốc repo, chặn secret, file build, file của OS/IDE. Lockfile được commit.
- Xoá code thử nghiệm `TestNativeIosModule/`.
- Thêm `README.md`, `LICENSE`, `SECURITY.md`, `CODEOWNERS`, `docs/SECRETS.md`, `src/.env.example`.
