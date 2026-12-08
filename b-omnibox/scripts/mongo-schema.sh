#!/usr/bin/env bash
# Đọc schema Mongo KHI CẦN (không chạy theo CI).
#   ONECONFIG_GPG_PASSPHRASE=… bash scripts/mongo-schema.sh [production] [mongo-schema.md]
# Phải chạy trên máy có IP đã whitelist ở Mongo. Lấy MONGO_SRV từ 1config.tar.gpg, chỉ đọc, không in giá trị.
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-production}"; out="${2:-mongo-schema.md}"
if [ -z "${ONECONFIG_GPG_PASSPHRASE:-}" ]; then
  read -rsp "Passphrase 1config: " ONECONFIG_GPG_PASSPHRASE; echo
fi
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
gpg -q --batch --pinentry-mode loopback --passphrase "$ONECONFIG_GPG_PASSPHRASE" -d 1config.tar.gpg | tar -xz -C "$tmp"
MONGO_SRV="$(sed -n 's/^MONGO_SRV=//p' "$tmp/1config/env/$mode.env")"
[ -n "$MONGO_SRV" ] || { echo "Không có MONGO_SRV trong env/$mode.env" >&2; exit 1; }
[ -d node_modules/mongodb ] || npm ci --omit=dev --no-audit --no-fund --ignore-scripts
MONGO_SRV="$MONGO_SRV" node scripts/mongo-schema.js > "$out"
echo "→ $out ($(grep -c '^### ' "$out") collection)"
