# integrate – integrate.gcalls.co

Backend mới cho **call.gcalls.co**, thay `mobile.gcalls.co` + `auth.gcalls.co`. Deno + Hono + TypeScript, chạy trên
Google Cloud Run (`omnibox-515602`, `asia-southeast1`).

| Endpoint | Truy cập | Mô tả |
|---|---|---|
| `GET /health` | công khai | sống/chết, `mode`, `commit` |
| `GET /health/mongo` | Basic auth | ping Mongo Atlas + danh sách database |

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
