# integrate – integrate.gcalls.co

Backend mới cho **call.gcalls.co**, thay `mobile.gcalls.co` + `auth.gcalls.co`. Deno + Hono + TypeScript, chạy trên
Google Cloud Run (`omnibox-515602`, `asia-southeast1`).

| Endpoint | Truy cập | Mô tả |
|---|---|---|
| `GET /healthz` | công khai | sống/chết, `mode`, `commit` |
| `GET /healthz/mongo` | Basic auth | ping Mongo Atlas + danh sách database |

## Chạy local
```bash
ONECONFIG_GPG_PASSPHRASE=… bash scripts/1config.sh unpack   # → 1config/
bash 1config/cp.sh local                                     # → .env + .deploy/   (Windows: .\1config\cp.ps1 local)
deno task dev                                                # http://localhost:8080/healthz
deno task check && deno task test
```
Sửa bí mật: chỉnh `1config/…` rồi `bash scripts/1config.sh pack` (tar.gz + gpg AES256) – chỉ commit `1config.tar.gpg`.

## CI/CD (`.github/workflows/integrate.yml`)
```
dev-*  ──PR──► dev ──PR──► test ──PR──► main
 check          build image :<cây integrate/> → integrate-dev
                               cùng image → integrate-test
                                              cùng image → integrate (integrate.gcalls.co)
```
Image: `asia-southeast1-docker.pkg.dev/omnibox-515602/omnibox/integrate:<tree>`. Một service account duy nhất:
`play-publisher@omnibox-515602` (WIF cho CI + runtime Cloud Run).
