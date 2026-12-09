#!/usr/bin/env bash
# 1config của integrate/: thư mục bí mật 1config/ ⇄ 1config.tar.gpg (tar.gz + gpg AES256).
#   bash scripts/1config.sh unpack   → giải mã ra 1config/      (cần ONECONFIG_GPG_PASSPHRASE)
#   bash scripts/1config.sh pack     → nén + mã hoá 1config/ thành 1config.tar.gpg
#   bash scripts/1config.sh clean    → xoá 1config/, .env, .deploy/
# Sau unpack: bash 1config/cp.sh <local|dev|test|production> để dịch chuyển cấu hình vào chỗ rồi mới build/deploy.
set -euo pipefail
cd "$(dirname "$0")/.."
pass() { : "${ONECONFIG_GPG_PASSPHRASE:?đặt ONECONFIG_GPG_PASSPHRASE}"; printf '%s' "$ONECONFIG_GPG_PASSPHRASE"; }
case "${1:-}" in
  unpack)
    rm -rf 1config
    pass | gpg -q --batch --pinentry-mode loopback --passphrase-fd 0 -d 1config.tar.gpg | tar -xz ;;
  pack)
    [ -d 1config ] || { echo "thiếu 1config/" >&2; exit 1; }
    tar -cz 1config | gpg -q --batch --yes --pinentry-mode loopback --passphrase-fd 3 \
      --symmetric --cipher-algo AES256 -o 1config.tar.gpg 3< <(pass)
    echo "→ 1config.tar.gpg" ;;
  clean) rm -rf 1config .deploy .env ;;
  *) echo "Dùng: $0 unpack|pack|clean" >&2; exit 2 ;;
esac
