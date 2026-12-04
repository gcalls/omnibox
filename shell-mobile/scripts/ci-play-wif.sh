#!/usr/bin/env bash
# =====================================================================================
#  ci-play-wif.sh – đọc cấu hình Workload Identity Federation cho Google Play (chạy trong shell-mobile/,
#  sau scripts/ci-1config.sh). Không có khoá: bước google-github-actions/auth đổi OIDC token của GitHub
#  lấy access token (scope androidpublisher) của play-publisher@omnibox-515602.
#  1config/android/wif.env: WIF_PROVIDER, WIF_SERVICE_ACCOUNT  →  $GITHUB_OUTPUT: provider=, service_account=
# =====================================================================================
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/1config/android/wif.env"
[ -f "$ENV_FILE" ] || { echo "::error::Thiếu 1config/android/wif.env – giải mã 1config trước"; exit 1; }
# shellcheck disable=SC1090
set -a; . "$ENV_FILE"; set +a
for k in WIF_PROVIDER WIF_SERVICE_ACCOUNT; do
  [ -n "${!k:-}" ] || { echo "::error::wif.env thiếu $k"; exit 1; }
done
{ echo "provider=$WIF_PROVIDER"; echo "service_account=$WIF_SERVICE_ACCOUNT"; } >> "${GITHUB_OUTPUT:-/dev/stdout}"
echo "✔ WIF Google Play → $WIF_SERVICE_ACCOUNT"
