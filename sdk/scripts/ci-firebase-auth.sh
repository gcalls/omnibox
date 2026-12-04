#!/usr/bin/env bash
# =====================================================================================
#  ci-firebase-auth.sh – chuẩn bị firebase-tools cho workflow sdk.yml (chạy từ gốc repo).
#    - giải mã sdk/1config.tar.gpg (secret DUY NHẤT của repo: ONECONFIG_GPG_PASSPHRASE) vào $RUNNER_TEMP (ngoài repo)
#    - đọc 1config/firebase.env → FIREBASE_PROJECT, FIREBASE_SITE, PUBLIC_URL (ghi vào $GITHUB_ENV cho các bước sau)
#    - 1config/firebase-service-account.json → GOOGLE_APPLICATION_CREDENTIALS
#    - gắn hosting target "sdk" (firebase.json) với site → sdk/.firebaserc
#  --clean: xoá bản giải mã và .firebaserc
#  Env: ONECONFIG_GPG_PASSPHRASE, FIREBASE_TOOLS, RUNNER_TEMP, GITHUB_ENV
#  Nội dung 1config: xem sdk/README.md (mục "Cấu hình").
# =====================================================================================
set -euo pipefail
DIR="${RUNNER_TEMP:?}/sdk-1config"

if [ "${1:-}" = "--clean" ]; then
  rm -rf "$DIR" sdk/.firebaserc
  exit 0
fi

[ -n "${ONECONFIG_GPG_PASSPHRASE:-}" ] || { echo "::error::Thiếu secret ONECONFIG_GPG_PASSPHRASE"; exit 1; }
[ -f sdk/1config.tar.gpg ] || { echo "::error::Thiếu sdk/1config.tar.gpg"; exit 1; }
umask 077
rm -rf "$DIR" && mkdir -p "$DIR"
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" sdk/1config.tar.gpg | tar -xz -C "$DIR"

ENV_FILE="$DIR/1config/firebase.env"
KEY="$DIR/1config/firebase-service-account.json"
[ -f "$ENV_FILE" ] || { echo "::error::1config thiếu firebase.env"; exit 1; }
[ -f "$KEY" ] || { echo "::error::1config thiếu firebase-service-account.json"; exit 1; }
# shellcheck disable=SC1090
set -a; . "$ENV_FILE"; set +a
PUBLIC_URL="${PUBLIC_URL:-https://sdk.gcalls.co}"
[ -n "${FIREBASE_PROJECT:-}" ] && [ -n "${FIREBASE_SITE:-}" ] || { echo "::error::firebase.env thiếu FIREBASE_PROJECT / FIREBASE_SITE"; exit 1; }
jq -e '.type == "service_account"' "$KEY" >/dev/null || { echo "::error::firebase-service-account.json không phải JSON service account"; exit 1; }

{
  echo "FIREBASE_PROJECT=$FIREBASE_PROJECT"
  echo "FIREBASE_SITE=$FIREBASE_SITE"
  echo "PUBLIC_URL=$PUBLIC_URL"
  echo "GOOGLE_APPLICATION_CREDENTIALS=$KEY"
} >> "${GITHUB_ENV:-/dev/null}"
export GOOGLE_APPLICATION_CREDENTIALS="$KEY"

cd sdk
npx -y "${FIREBASE_TOOLS:-firebase-tools@15}" target:apply hosting sdk "$FIREBASE_SITE" --project "$FIREBASE_PROJECT" >/dev/null
echo "✔ Firebase: project $FIREBASE_PROJECT, site $FIREBASE_SITE ($PUBLIC_URL)"
