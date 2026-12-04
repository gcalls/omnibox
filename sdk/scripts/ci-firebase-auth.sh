#!/usr/bin/env bash
# =====================================================================================
#  ci-firebase-auth.sh – chuẩn bị firebase-tools cho workflow sdk.yml (chạy từ gốc repo).
#    - kiểm tra vars SDK_FIREBASE_PROJECT / SDK_FIREBASE_SITE và secret FIREBASE_SERVICE_ACCOUNT_SDK
#    - ghi service account ra $RUNNER_TEMP (ngoài repo) → GOOGLE_APPLICATION_CREDENTIALS
#    - gắn hosting target "sdk" (firebase.json) với site → sdk/.firebaserc
#  --clean: xoá file khoá và .firebaserc
#  Env: SA (JSON), FIREBASE_PROJECT, FIREBASE_SITE, FIREBASE_TOOLS, RUNNER_TEMP, GITHUB_ENV
# =====================================================================================
set -euo pipefail
KEY="${RUNNER_TEMP:?}/firebase-sa.json"

if [ "${1:-}" = "--clean" ]; then
  rm -f "$KEY" sdk/.firebaserc
  exit 0
fi

missing=()
[ -n "${FIREBASE_PROJECT:-}" ] || missing+=("vars.SDK_FIREBASE_PROJECT")
[ -n "${FIREBASE_SITE:-}" ] || missing+=("vars.SDK_FIREBASE_SITE")
[ -n "${SA:-}" ] || missing+=("secrets.FIREBASE_SERVICE_ACCOUNT_SDK")
if [ ${#missing[@]} -gt 0 ]; then
  echo "::error::Thiếu cấu hình Actions: ${missing[*]} (xem đầu .github/workflows/sdk.yml)"; exit 1
fi

umask 077
printf '%s' "$SA" > "$KEY"
jq -e '.type == "service_account"' "$KEY" >/dev/null || { echo "::error::FIREBASE_SERVICE_ACCOUNT_SDK không phải JSON service account"; exit 1; }
echo "GOOGLE_APPLICATION_CREDENTIALS=$KEY" >> "$GITHUB_ENV"
export GOOGLE_APPLICATION_CREDENTIALS="$KEY"

cd sdk
npx -y "${FIREBASE_TOOLS:-firebase-tools@15}" target:apply hosting sdk "$FIREBASE_SITE" --project "$FIREBASE_PROJECT" >/dev/null
echo "✔ Firebase: project $FIREBASE_PROJECT, site $FIREBASE_SITE"
