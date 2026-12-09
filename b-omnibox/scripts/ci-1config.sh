#!/usr/bin/env bash
# CI b-omnibox: giải mã 1config.tar.gpg (passphrase = secret ONECONFIG_GPG_PASSPHRASE duy nhất)
#   bash scripts/ci-1config.sh --decrypt             → chỉ giải mã 1config/
#   bash scripts/ci-1config.sh --clean               → xoá 1config/
set -euo pipefail
cd "$(dirname "$0")/.."

decrypt() {
  : "${ONECONFIG_GPG_PASSPHRASE:?thiếu secret ONECONFIG_GPG_PASSPHRASE}"
  rm -rf ./1config
  gpg -q --batch --pinentry-mode loopback --passphrase "$ONECONFIG_GPG_PASSPHRASE" -d 1config.tar.gpg | tar -xz
}

case "${1:-}" in
  --decrypt) decrypt ;;
  --clean)
    rm -rf ./1config ;;
  *) echo "Dùng: $0 --decrypt | --clean" >&2; exit 2 ;;
esac
