#!/usr/bin/env bash
# =====================================================================================
#  ci-1config.sh – giải mã shell-mobile/1config.tar.gpg và chạy `1config/cp.sh production` (CI).
#  Mọi nhánh dùng cấu hình production: build một lần trên dev rồi dùng lại tới khi phát hành.
#  Cách dùng (trong shell-mobile/):  bash scripts/ci-1config.sh          giải mã + cp.sh production
#                                     bash scripts/ci-1config.sh --clean  dọn cấu hình đã giải mã
#  Env: ONECONFIG_GPG_PASSPHRASE (secret)
# =====================================================================================
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [ "${1:-}" = "--clean" ]; then
  [ -f 1config/cp.sh ] && bash 1config/cp.sh --clean || true
  rm -rf 1config
  exit 0
fi
[ -n "${ONECONFIG_GPG_PASSPHRASE:-}" ] || { echo "::error::Thiếu secret ONECONFIG_GPG_PASSPHRASE"; exit 1; }
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
bash 1config/cp.sh production
