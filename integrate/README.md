# integrate – integrate.gcalls.co

Backend mới cho **call.gcalls.co**, thay `mobile.gcalls.co` + `auth.gcalls.co`. Deno + Hono + TypeScript, chạy trên
Google Cloud Run (`omnibox-515602`, `asia-southeast1`).

| Endpoint | Truy cập | Mô tả |
|---|---|---|
| `GET /health` | công khai | sống/chết, `mode`, `commit` |
| `GET /health/mongo` | Basic auth | ping Mongo Atlas + danh sách database |
| `GET /auth/:tenant/options` | công khai | `{ idTenant, methods, providerId }` – email link luôn có, OIDC khi tổng đài bật |
| `POST /auth/session` | Bearer Firebase ID token | gắn claim `tenants`, ghi bản chiếu Firestore, trả cấu hình lần đầu |
| `POST /jobs/flush` | Basic auth | job đợt: Firestore `<t>_calls`, `<t>_agentLogs` → Mongo `<t>_<timeNumber>` |
| `GET\|POST /:idTenant/:idUser/:apiKey/:adapter/:fn` | apiKey (giá trị cũ) hoặc header `X-Api-Key` | admin, thay đổi hàng loạt, so I/O |

## Cấu trúc (P0)
```
src/db/naming.ts      tên collection, timeNumber (UTC, mốc 2026-01-01)
src/db/envelope.ts    document 3 phần: upsertByKey / archiveByKey / appendTx (_m · v1 · _h)
src/db/store.ts       Store: MongoStore (Atlas) · MemoryStore (test)
src/tenants.ts        bảng RAM tên/realm → idTenant
src/auth.ts           /auth/* (Firebase Auth, Keycloak OIDC tuỳ chọn)
src/router.ts         route adapter + registry function
src/projection.ts     bản chiếu Firestore (không bao giờ có apiKey / fields)
src/jobs/flush.ts     job đợt Firestore → Mongo (idempotent)
src/migrate/          khung chuyển dữ liệu + mapper (thêm từ P1)
scripts/migrate.ts    --list · --source <db.collection> [--tenant] [--dry-run]
scripts/console-compare.js   so I/O mobile.gcalls.co ↔ integrate trong DevTools
rules/                Firestore + RTDB rules (bản nháp, publish tay)
```

## Chạy local
```bash
ONECONFIG_GPG_PASSPHRASE=… bash scripts/1config.sh unpack   # → 1config/
bash 1config/cp.sh local                                     # → .env + .deploy/   (Windows: .\1config\cp.ps1 local)
deno task dev                                                # http://localhost:8080/health
deno task check && deno task test
```
Sửa bí mật: chỉnh `1config/…` rồi `bash scripts/1config.sh pack` (tar.gz + gpg AES256) – chỉ commit `1config.tar.gpg`.

## CI/CD (`.github/workflows/integrate.yml`)

Một service Cloud Run `integrate`, mỗi nhánh một **tag revision** (giống channel của Firebase Hosting):

```
dev-*  ──PR──► dev ──────────PR──► test ──────────PR──► main
 check          build image         cùng image          cùng image
                → tag dev (0%)      → tag test (0%)     → tag prod (100%) = integrate.gcalls.co
                https://dev---integrate-….a.run.app      https://test---…
```

Image: `asia-southeast1-docker.pkg.dev/omnibox-515602/omnibox/integrate:<tree>`. Một service account duy nhất:
`play-publisher@omnibox-515602` (WIF cho CI + runtime Cloud Run).
