#!/usr/bin/env bash
# =====================================================================================
#  ci-1config.sh – CI: giải mã f-callbox/1config.tar.gpg (secret DUY NHẤT của repo: ONECONFIG_GPG_PASSPHRASE) và
#  copy cấu hình build (.env, src/config/servers.json) bằng 1config/cp.sh <mode>. Chạy từ gốc repo.
#    bash f-callbox/scripts/ci-1config.sh production     build
#    bash f-callbox/scripts/ci-1config.sh --firebase     chỉ đọc 1config/firebase.env → $GITHUB_ENV / $GITHUB_OUTPUT
#    bash f-callbox/scripts/ci-1config.sh --clean        xoá bản giải mã + file đã copy
# =====================================================================================
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ "${1:-}" = "--clean" ]; then
  [ -f 1config/cp.sh ] && bash 1config/cp.sh --clean >/dev/null || true
  rm -rf 1config
  exit 0
fi
[ -n "${ONECONFIG_GPG_PASSPHRASE:-}" ] || { echo "::error::Thiếu secret ONECONFIG_GPG_PASSPHRASE"; exit 1; }
if [ ! -d 1config ]; then
  umask 077
  gpg --batch --yes --quiet --pinentry-mode loopback --decrypt --passphrase "$ONECONFIG_GPG_PASSPHRASE" 1config.tar.gpg | tar -xz
fi

if [ "${1:-}" = "--firebase" ]; then
  # shellcheck disable=SC1091
  set -a; . 1config/firebase.env; set +a
  for k in FIREBASE_PROJECT FIREBASE_SITE PUBLIC_URL WIF_PROVIDER WIF_SERVICE_ACCOUNT; do
    [ -n "${!k:-}" ] || { echo "::error::1config/firebase.env thiếu $k"; exit 1; }
  done
  { echo "FIREBASE_PROJECT=$FIREBASE_PROJECT"; echo "FIREBASE_SITE=$FIREBASE_SITE"; echo "PUBLIC_URL=$PUBLIC_URL"; } >> "${GITHUB_ENV:-/dev/null}"
  { echo "wif_provider=$WIF_PROVIDER"; echo "wif_service_account=$WIF_SERVICE_ACCOUNT"; } >> "${GITHUB_OUTPUT:-/dev/null}"
  echo "✔ Firebase: project $FIREBASE_PROJECT, site $FIREBASE_SITE ($PUBLIC_URL)"
  exit 0
fi

bash 1config/cp.sh "${1:-production}" --strict
