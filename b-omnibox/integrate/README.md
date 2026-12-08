# m-integrate-service

Dịch vụ quản lý integrator (HubSpot, Sapo, Nhanh.vn, FPT, MIO, VietGuys, Nexmo, Salesforce): cấu hình template/endpoint,
OAuth với CRM, khôi phục call log về CRM. Express + EJS, Node 14.

## Cấu hình và bí mật – `1config`

Mọi biến môi trường nằm trong `.env` (danh sách: `.env.example`). Giá trị thật nằm trong bundle mã hoá
`1config.tar.gpg` (cùng cơ chế `m-mobile-service`). Passphrase: GitHub secret `ONECONFIG_GPG_PASSPHRASE`.

```bash
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
npm install
bash 1config/cp.sh production     # local | production | vn (các chế độ khác: 1config/README.md)
npm run dev
```

Chi tiết: `1config/README.md` (sau khi giải mã).

Bắt buộc từ 1.1.0: `SESSION_SECRET`, `SAPO_CLIENT_ID`, `SAPO_CLIENT_SECRET` (trước đây hardcode trong mã nguồn),
và tuỳ chọn `RECORD_DOMAIN_OLD` / `RECORD_DOMAIN_NEW`.

## Bên thứ ba

`static/material-kit/`: Material Kit v2.0.4 của Creative Tim, MIT. Xem `static/material-kit/LICENSE.md`.
