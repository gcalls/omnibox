# f-callbox

Web app Callbox (React, CRA + craco) – được app Omnibox (`shell-mobile`) bọc trong WebView và nhúng vào các CRM.
Thư mục `terms/` là trang điều khoản (Firebase Hosting, xem `terms/README.md`).

## Cấu hình và bí mật – `1config`

Mọi `.env`, cấu hình Cloudflare, CouchDB local… nằm trong bundle mã hoá `1config.tar.gpg` (cùng cơ chế
`shell-mobile`). Passphrase: GitHub secret `ONECONFIG_GPG_PASSPHRASE` – hỏi người quản lý dự án.

```bash
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
bash 1config/cp.sh production     # local | production | vn → .env (+ wrangler.toml, docker-compose.yml, local.ini)
```

Chi tiết: `1config/README.md` (sau khi giải mã).

## Chạy

```bash
npm run installpackage   # cần NPM_TOKEN trong .env (registry @gcalls trên GitLab)
npm start                # cổng 5001
npm run build
```
