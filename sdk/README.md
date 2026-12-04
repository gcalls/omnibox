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
   - Lỗi ngay nếu CHANGELOG thiếu mục của phiên bản đó, hoặc phiên bản đã phát hành mà `call/` đã đổi.
   - Phiên bản đã phát hành và `call/` không đổi (chỉ đổi CI / cấu hình): dev, test, main đều bỏ qua build / deploy
     và vẫn xanh (`scripts/ci-release-state.sh`). Thay đổi ngoài `call/` được deploy cùng phiên bản kế tiếp.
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

## Cấu hình

**Bí mật**: GitHub chỉ có **một** secret `ONECONFIG_GPG_PASSPHRASE` (dùng chung cả monorepo). Mọi cấu hình CI của SDK nằm trong
`sdk/1config.tar.gpg` (mã hoá AES256), giải mã ở `scripts/ci-firebase-auth.sh` – không dùng biến / secret GitHub nào khác.

```
1config/
  firebase.env   FIREBASE_PROJECT=omnibox-515602
                 FIREBASE_SITE=omnibox-sdk
                 PUBLIC_URL=https://sdk.gcalls.co
                 WIF_PROVIDER=projects/794306616515/locations/global/workloadIdentityPools/github/providers/omnibox
                 WIF_SERVICE_ACCOUNT=play-publisher@omnibox-515602.iam.gserviceaccount.com
```

**Đăng nhập Google: Workload Identity Federation – không có khoá service account.**

```
GitHub Actions ──OIDC token──► Google STS (pool github / provider omnibox, chỉ nhận repo gcalls/omnibox)
                                └─► mượn quyền play-publisher@omnibox-515602 ──► Firebase Hosting
```

- Job cần `permissions: id-token: write`; bước `google-github-actions/auth@v3` tạo credentials tạm cho firebase-tools.
- Bước "Kiểm tra quyền Firebase (chỉ đọc)" liệt kê preview channel để xác nhận WIF chạy được.
- Quyền của SA: Firebase Hosting Admin + API Keys Viewer (IAM). Quyền mượn SA: `roles/iam.workloadIdentityUser`
  cấp cho `principalSet://…/workloadIdentityPools/github/attribute.repository/gcalls/omnibox`.

Sửa cấu hình (từ thư mục `sdk/`):

```bash
gpg -d 1config.tar.gpg | tar -xz                     # giải mã → 1config/ (đã có trong .gitignore)
# … sửa file trong 1config/ …
tar -czf - 1config | gpg --symmetric --cipher-algo AES256 -o 1config.tar.gpg && rm -rf 1config
```

**Firebase**: project `omnibox-515602`, Hosting site `omnibox-sdk` (`omnibox-sdk.web.app`), custom domain `sdk.gcalls.co`.

**DNS** (Cloudflare, zone gcalls.co) – Firebase Hosting, Advanced setup; comment theo quy ước `<người tạo> - <mô tả>`:

| Loại | Tên | Giá trị | Proxy | Comment |
| --- | --- | --- | --- | --- |
| A | `sdk` | `199.36.158.100` | **Proxied** (mây cam) | `phucpt - firebase host omnibox-sdk` |
| TXT | `sdk` | `hosting-site=omnibox-sdk` | – | `phucpt - firebase host omnibox-sdk` |
| TXT | `_acme-challenge.sdk` | giá trị Firebase hiển thị (nếu yêu cầu) | – | `phucpt - firebase host omnibox-sdk` |

Bản ghi A đi qua proxy Cloudflare nên Firebase không tự xác minh được qua IP: chứng chỉ SSL cấp qua bản ghi
`_acme-challenge` (DNS-01). Chế độ SSL/TLS của zone phải là **Full** hoặc **Full (strict)**, tránh vòng lặp chuyển hướng.

## Chạy thử tại máy

```bash
cd call
npm install
npm run serve      # build + zip + dựng site → http://localhost:8080/call/
```
