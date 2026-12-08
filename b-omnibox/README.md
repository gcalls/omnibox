# b-omnibox

Backend Omnibox: gộp `m-mobile-service` (→ `mobile/`) và `m-integrate-service` (→ `integrate/`) thành **một** tiến trình,
chạy trên **Firebase App Hosting** (`omnibox-515602`, backend `b-omnibox`, gói Blaze), domain chung `integrate.gcalls.co`.

```
GET /healthz                 kiểm tra sống
*   /{sip domain}/mobile/*   API mobile – đang chuyển Keycloak → Firebase Authentication (tạm trả 503)
*   /{sip domain}/*          integrate
*   /*                       integrate – giữ đường dẫn cũ cho callback OAuth / webhook bên thứ ba
```

## Lộ trình

- [x] Gộp thư mục, 1 `Dockerfile`, 1 `1config.tar.gpg`, CI `.github/workflows/b-omnibox.yml` (nhánh `dev-1.0.0-backend`)
- [x] Bỏ Redis ở integrate (token OAuth giữ trong bộ nhớ)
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

Push `dev-1.0.0-backend` (đổi `b-omnibox/**`) → build + smoke local → giải mã 1config → **sinh `apphosting.yaml`**
(runConfig từ `1config/apphosting.env`, `env` từ `1config/env/<mode>.env`; không Secret Manager) →
`firebase deploy --only apphosting:b-omnibox` (source → Cloud Build → App Hosting) → smoke `/healthz`.

- `apphosting.yaml` chứa bí mật: **không commit** (CI chặn nếu bị commit). Không thêm vào `.gitignore` vì App Hosting bỏ qua file trong `.gitignore` khi upload.
- Secret GitHub duy nhất: `ONECONFIG_GPG_PASSPHRASE`; đăng nhập Google bằng WIF (service account dùng chung).
- `Dockerfile` giữ cho phương án tự host (server riêng).

Đọc schema Mongo **khi cần** (không chạy theo push):
- local, trên máy đã whitelist IP ở Mongo: `npm run mongo-schema` (hỏi passphrase) → `mongo-schema.md`
- hoặc GitHub: Actions → b-omnibox → Run workflow → `task = mongo-schema` → artifact `mongo-schema` (IP runner phải được whitelist)
