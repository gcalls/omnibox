# f-callbox → call.gcalls.co

Web app Callbox (React, CRA 4 + craco). App Omnibox (`shell-mobile`) bọc nó trong WebView, CRM nhúng nó qua
`shell-extension` / `shell-cti`, và từ 1.1.0 nó chạy độc lập ở **https://call.gcalls.co** (Firebase Hosting, site
`omnibox-515602`, cùng site với trang điều khoản). Thư mục `terms/` được build chung vào `/terms`.

```
call.gcalls.co/            ← build/ (React)  + <script> sdk-callpack từ CDN sdk.gcalls.co
call.gcalls.co/terms/*     ← terms/build.py
terms.gcalls.co/*          ─301 (cấp domain)─► call.gcalls.co/*
callbox · callbox2 · box.gcalls.co   đã thêm vào Firebase (SSL sẵn); DNS vẫn trỏ Cloudflare Pages tới khi chuyển
```

## Thành phần chính

| Việc | Ở đâu |
| --- | --- |
| Gọi SIP / WebRTC | `sdk-callpack` tải từ CDN (`REACT_APP_SDK_CALLPACK_URL`, ghim phiên bản). `src/lib/callpackAdapter.js` giữ nguyên API của SDK cũ (`@devops_gcalls/gcalls-web-sdk`) nên `components/index.tsx` gần như không đổi. JsSIP / PouchDB **không còn build vào callbox** |
| Call log | Firestore `sip/<SIP domain>/calllogs` (`src/lib/firestoreCalllogs.js`; alias domain gộp qua `REACT_APP_SIP_DOMAIN_ALIASES`). Vẫn gửi `postGcallsLog` tới mobile.gcalls.co trong giai đoạn debug. PouchDB/CouchDB đã bỏ |
| Đăng nhập, cấu hình agent | Keycloak (auth.gcalls.co) + mobile.gcalls.co – **giữ nguyên** trong giai đoạn debug |
| Cấu hình theo server | `src/config/servers.json` (copy từ 1config, không mật khẩu) – thay package `@gcalls/gcallsconfig` |
| Gọi từ link `tel:` (Omnibox ≥ 1.1.0) | `components/index.tsx`: đọc `window.__OMNIBOX_PENDING_CALL__` + tin `{ phoneNumber }`, trả `PHONE_RECEIVED`, giữ số tới khi đăng nhập + REGISTER xong rồi gọi (tối đa 90 giây) |

## Cấu hình – `1config`

Mọi `.env` và cấu hình nằm trong `1config.tar.gpg` (cùng cơ chế `shell-mobile`). Passphrase: GitHub secret
`ONECONFIG_GPG_PASSPHRASE`. Không còn `NPM_TOKEN` (không dùng package riêng của registry @gcalls).

```bash
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
bash 1config/cp.sh production     # local | production | vn → .env, src/config/servers.json (+ file tuỳ chọn)
```

Chi tiết: `1config/README.md` (sau khi giải mã).

## Chạy và build

```bash
npm ci --legacy-peer-deps
npm start                                         # cổng 5001
NODE_OPTIONS=--openssl-legacy-provider npx craco build
python3 terms/build.py --out build/terms
```

`package-lock.json` được commit để build lặp lại được (không có lockfile, `@headlessui/react` mới kéo theo mã
webpack 4 không đọc được). Node ≥ 17 cần `NODE_OPTIONS=--openssl-legacy-provider` (webpack 4).

## Deploy – `.github/workflows/f-callbox.yml`

`dev` build một lần (artifact `callbox`) → PR `dev → test`: preview channel `test` → PR `test → main`:
`hosting:clone test → live` (call.gcalls.co). Đăng nhập Google bằng Workload Identity Federation, không có khoá.

Đăng nhập Keycloak chỉ chạy trên domain đã khai báo trong client `extension` của auth.gcalls.co (Valid Redirect URIs,
Web Origins). Domain preview `*.web.app` chưa khai báo thì chỉ kiểm tra được giao diện, chưa đăng nhập được.

Tuỳ biến CRM theo khách hàng đã gỡ khỏi callbox: xem `note.md`.
