# m-mobile-service

## Cấu hình và bí mật – `1config`

`.env` (kể cả `SESSION_SECRET`), `keycloak.json` và bản vá `keycloak-connect-multirealm` nằm trong bundle mã hoá
`1config.tar.gpg` (cùng cơ chế `shell-mobile`). Passphrase: GitHub secret `ONECONFIG_GPG_PASSPHRASE`.

```bash
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
npm install
bash 1config/cp.sh production     # local | production | vn
npm run dev
```

Chi tiết: `1config/README.md` (sau khi giải mã).
