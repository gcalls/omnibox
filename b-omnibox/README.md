# b-omnibox

Backend Omnibox: gộp `m-mobile-service` (→ `mobile/`) và `m-integrate-service` (→ `integrate/`) thành **một** tiến trình,
chạy trên **Cloud Run** (`omnibox-515602`, `asia-southeast1`), domain chung `integrate.gcalls.co`.

```
GET /healthz                 kiểm tra sống
*   /{sip domain}/mobile/*   API mobile – đang chuyển Keycloak → Firebase Authentication (tạm trả 503)
*   /{sip domain}/*          integrate
*   /*                       integrate – giữ đường dẫn cũ cho callback OAuth / webhook bên thứ ba
```

## Lộ trình

- [x] Gộp thư mục, 1 `Dockerfile`, 1 `1config.tar.gpg`, CI `.github/workflows/b-omnibox.yml` (nhánh `dev-1.0.0-backend`)
- [x] Bỏ Redis ở integrate (token OAuth giữ trong bộ nhớ, Cloud Run `min-instances=1`)
- [ ] Firebase Authentication (custom claims `callcenterId`, `role`) thay Keycloak cho mobile
- [ ] Đọc/ghi cấu hình (integrator, endpoint, token) thẳng Mongo thay m-access-service → sau này Firestore
- [ ] Dữ liệu hoạt động (call log, contact, activity, SMS) đẩy qua integrator `GCALLS` (như Hubspot)
- [ ] Bỏ Redis pub/sub + socket.io ở mobile
- [ ] File CDN (static.gcalls.co) → Firebase Hosting (tạm thời vẫn tải từ static.gcalls.co)

## Chạy local

```bash
gpg --batch --pinentry-mode loopback --passphrase '<…>' -d 1config.tar.gpg | tar -xz
bash 1config/cp.sh local        # → .env
npm ci && npm start             # http://localhost:8080/healthz
```

## CI/CD

Push `dev-1.0.0-backend` (đổi `b-omnibox/**`) → build + smoke local → image **public** `ghcr.io/gcalls/b-omnibox:<sha>`
(Cloud Run kéo trực tiếp, không cần Artifact Registry; image không chứa bí mật) → `gcloud run deploy b-omnibox` → smoke `/healthz`.
Job `mongo-schema` (chỉ đọc, không chặn deploy) liệt kê database/collection/trường → artifact `mongo-schema`.
Secret GitHub duy nhất: `ONECONFIG_GPG_PASSPHRASE`; đăng nhập Google bằng WIF (service account dùng chung).
