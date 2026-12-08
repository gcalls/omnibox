# gcallsconfig – package `@gcalls/gcallsconfig`

Đóng gói cấu hình theo server mobile (couchdb, keycloak, recordHost…) cho `f-callbox` dưới dạng mã hoá AES:
`config.json` → `callbox-config-encrypt.json` → `build/index.js` (`getCallboxConfigEncrypt()`).
`f-callbox/src/config/configEncrypt.js` giải bằng `REACT_APP_CONFIG_KEY`.

## Cấu hình và khoá – `1config`

`config.json` và `.env` (`CONFIG_KEY`) nằm trong bundle mã hoá `1config.tar.gpg` (cùng cơ chế `shell-mobile`).
Passphrase: GitHub secret `ONECONFIG_GPG_PASSPHRASE`. `build/` **không** commit (repo public) – sinh lại khi build.

```bash
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
bash 1config/cp.sh               # published (mặc định, = bản 1.0.33) | on-demand
npm install && npm run build
npm version patch                # không publish (package private): f-callbox đã thay bằng src/config/servers.json
```

Chi tiết: `1config/README.md` (sau khi giải mã).
