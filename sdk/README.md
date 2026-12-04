# sdk – sdk.gcalls.co

Các SDK trình duyệt, phát hành qua CDN (Firebase Hosting) tại `https://sdk.gcalls.co/<sdk>/`.

| Thư mục | SDK | Trang |
| --- | --- | --- |
| `call/` | `sdk-callpack.js` – gọi điện SIP/WebRTC, call log tuỳ chọn | `/call/`, `/call/demo.html` |
| `sms/` | (dự kiến) | `/sms/` |
| `ott/` | (dự kiến) | `/ott/` |

```
sdk/
  firebase.json            hosting (target "sdk"), header CORS + cache
  site/index.html          trang gốc sdk.gcalls.co/
  scripts/                 CI: ci-find-build.sh, ci-firebase-auth.sh
  call/                    package sdk-call (src/, test/, site/, scripts/)
  public/                  (không commit) site dựng bởi call/scripts/site.mjs
```

## Cấu trúc URL (`call/`)

| URL | Nội dung | Cache |
| --- | --- | --- |
| `/call/` | trang giới thiệu (5 ngôn ngữ), phiên bản, changelog | no-cache |
| `/call/demo.html` | demo gọi thử + xem call log (PouchDB / Firestore) | no-cache |
| `/call/sdk-callpack.js` (+ `jssip.js`, `pouchdb.js`, `firestore.js`) | bản mới nhất | 5 phút |
| `/call/<version>/…` | bản cố định | 1 năm, immutable |
| `/call/download/sdk-call-<version>.zip` | file tải về | 1 năm |
| `/call/versions.json`, `/call/build.json` | danh sách phiên bản / thông tin bản build | no-cache |

## Luồng phát hành (`.github/workflows/sdk.yml`)

Mọi thay đổi vào `dev`, `test`, `main` đều qua PR (ruleset). `test` chỉ nhận PR từ `dev`, `main` chỉ nhận PR từ `test`.

1. **dev**: build → test → zip. Zip được lưu thành artifact `sdk-call` (90 ngày) để tải về.
   - Lỗi ngay nếu phiên bản đã phát hành hoặc CHANGELOG thiếu mục của phiên bản đó.
2. **PR dev → test**: check "Bản build dev sẵn sàng" yêu cầu có bản build dev khớp cây `sdk/`.
3. **test**: không build lại.
   - Lấy zip của dev cùng các bản đã phát hành (GitHub Release), dựng site.
   - Deploy lên Firebase preview channel `test` (hết hạn sau 30 ngày), rồi **xoá artifact**.
   - Link preview, demo và zip hiện trong Summary của lần chạy.
4. **main**:
   - Kiểm tra preview `test` đúng cây `sdk/` của main (`call/build.json`) và đúng sha256 của zip.
   - `hosting:clone test → live`: production là chính bản đã xem ở preview.
   - Tạo GitHub Release `sdk-call-v<version>` kèm zip. Release là kho lưu các bản cũ để các lần deploy sau vẫn giữ được mọi phiên bản.

Ra phiên bản mới:
1. Tăng `version` trong `call/package.json`.
2. Thêm mục `## [x.y.z] - YYYY-MM-DD` vào `call/CHANGELOG.md`.
3. PR vào `dev` → PR `dev → test` → PR `test → main`.

Preview đã hết hạn trước khi merge `main` thì làm lại bước `dev → test`. Nếu artifact cũng đã bị xoá, chạy lại workflow `sdk` trên `dev` trước.

## Cấu hình một lần

**Firebase**
- Chọn hoặc tạo project, rồi Hosting → *Add another site*, vd. `gcalls-sdk`.
- Tạo service account có vai trò **Firebase Hosting Admin** và **API Keys Viewer**, tải file JSON.

**GitHub** (Settings → Secrets and variables → Actions)

| Loại | Tên | Giá trị |
| --- | --- | --- |
| Variable | `SDK_FIREBASE_PROJECT` | project id |
| Variable | `SDK_FIREBASE_SITE` | site id (vd. `gcalls-sdk`) |
| Variable | `SDK_PUBLIC_URL` | (tuỳ chọn) `https://sdk.gcalls.co` |
| Secret | `FIREBASE_SERVICE_ACCOUNT_SDK` | nội dung file JSON service account |

Không cần `1config`: mọi thứ CI dùng nằm trong GitHub Actions. File JSON service account không đưa vào repo.

**Tên miền**: Firebase Console → Hosting → site → *Add custom domain* → `sdk.gcalls.co`. Tạo đúng các bản ghi
Firebase hiển thị (DNS của gcalls.co nằm ở Cloudflare):

| Loại | Tên | Giá trị | Proxy |
| --- | --- | --- | --- |
| A | `sdk` | `199.36.158.100` | **DNS only** (mây xám) |
| TXT | `sdk` | `hosting-site=<SDK_FIREBASE_SITE>` | – |
| CNAME hoặc TXT `_acme-challenge.sdk` | (nếu Firebase yêu cầu) | giá trị Firebase cung cấp | DNS only |

Bật proxy Cloudflare (mây cam) sẽ làm Firebase không cấp được chứng chỉ SSL. Chứng chỉ thường có sau vài phút đến 24 giờ.

## Chạy thử tại máy

```bash
cd call
npm install
npm run serve      # build + zip + dựng site → http://localhost:8080/call/
```
