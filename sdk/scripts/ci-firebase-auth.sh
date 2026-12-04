#!/usr/bin/env bash
# =====================================================================================
#  ci-firebase-auth.sh – cấu hình Firebase cho workflow sdk.yml (chạy từ gốc repo).
#  Không có khoá service account: GitHub Actions đăng nhập Google bằng Workload Identity Federation (OIDC),
#  mượn quyền play-publisher@omnibox-515602 qua bước google-github-actions/auth.
#
#    (mặc định)  giải mã sdk/1config.tar.gpg (secret DUY NHẤT của repo: ONECONFIG_GPG_PASSPHRASE) vào $RUNNER_TEMP,
#                đọc 1config/firebase.env → FIREBASE_PROJECT, FIREBASE_SITE, PUBLIC_URL ($GITHUB_ENV)
#                và WIF_PROVIDER, WIF_SERVICE_ACCOUNT ($GITHUB_OUTPUT: wif_provider, wif_service_account)
#    --check     (sau bước auth) đọc danh sách preview channel – chỉ đọc, xác nhận WIF + quyền Firebase Hosting
#    --target    (sau bước auth) gắn hosting target "sdk" (firebase.json) với site → sdk/.firebaserc
#    --clean     xoá bản giải mã và .firebaserc
#  Env: ONECONFIG_GPG_PASSPHRASE, FIREBASE_TOOLS, RUNNER_TEMP, GITHUB_ENV, GITHUB_OUTPUT
#  Nội dung 1config: xem sdk/README.md (mục "Cấu hình").
# =====================================================================================
set -euo pipefail
DIR="${RUNNER_TEMP:?}/sdk-1config"
FT="${FIREBASE_TOOLS:-firebase-tools@15}"

case "${1:-}" in
  --clean)
    rm -rf "$DIR" sdk/.firebaserc
    exit 0 ;;
  --check)
    out="$(cd sdk && npx -y "$FT" hosting:channel:list --site "${FIREBASE_SITE:?}" --project "${FIREBASE_PROJECT:?}" --json 2>"$RUNNER_TEMP/fb-check.log" || true)"
    # luôn có ít nhất channel "live" – 0 hoặc JSON lạ nghĩa là không đọc được thật
    names="$(echo "$out" | jq -r '(.result.channels // .result // [])[]? | .name | split("/") | last' 2>/dev/null || true)"
    n="$(printf '%s' "$names" | grep -c . || true)"
    [ "$n" -ge 1 ] || {
      echo "$out"; grep -iE 'error|status|denied|permission|credential|auth' "$RUNNER_TEMP/fb-check.log" | grep -viE 'token\"|bearer|ya29' | tail -n 30
      echo "::error::Không đọc được Firebase Hosting bằng WIF – xem log ở trên (bước auth / quyền của service account)"; exit 1; }
    echo "✔ WIF: đọc được site $FIREBASE_SITE – channel: $(echo $names)"
    exit 0 ;;
  --target)
    cd sdk
    npx -y "$FT" target:apply hosting sdk "${FIREBASE_SITE:?}" --project "${FIREBASE_PROJECT:?}" >/dev/null
    echo "✔ Firebase: project $FIREBASE_PROJECT, site $FIREBASE_SITE ($PUBLIC_URL)"
    exit 0 ;;
esac

[ -n "${ONECONFIG_GPG_PASSPHRASE:-}" ] || { echo "::error::Thiếu secret ONECONFIG_GPG_PASSPHRASE"; exit 1; }
[ -f sdk/1config.tar.gpg ] || { echo "::error::Thiếu sdk/1config.tar.gpg"; exit 1; }
umask 077
rm -rf "$DIR" && mkdir -p "$DIR"
gpg --batch --yes --quiet --pinentry-mode loopback --decrypt \
    --passphrase "$ONECONFIG_GPG_PASSPHRASE" sdk/1config.tar.gpg | tar -xz -C "$DIR"

ENV_FILE="$DIR/1config/firebase.env"
[ -f "$ENV_FILE" ] || { echo "::error::1config thiếu firebase.env"; exit 1; }
# shellcheck disable=SC1090
set -a; . "$ENV_FILE"; set +a
PUBLIC_URL="${PUBLIC_URL:-https://sdk.gcalls.co}"
for k in FIREBASE_PROJECT FIREBASE_SITE WIF_PROVIDER WIF_SERVICE_ACCOUNT; do
  [ -n "${!k:-}" ] || { echo "::error::firebase.env thiếu $k"; exit 1; }
done

{
  echo "FIREBASE_PROJECT=$FIREBASE_PROJECT"
  echo "FIREBASE_SITE=$FIREBASE_SITE"
  echo "PUBLIC_URL=$PUBLIC_URL"
} >> "${GITHUB_ENV:-/dev/null}"
{
  echo "wif_provider=$WIF_PROVIDER"
  echo "wif_service_account=$WIF_SERVICE_ACCOUNT"
} >> "${GITHUB_OUTPUT:-/dev/null}"
echo "✔ 1config: project $FIREBASE_PROJECT, site $FIREBASE_SITE, WIF → $WIF_SERVICE_ACCOUNT"
