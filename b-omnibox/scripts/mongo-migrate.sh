#!/usr/bin/env bash
# Chuyển các collection b-omnibox cần (note.md §5) từ Mongo nguồn chạy LOCAL sang Mongo Atlas (MONGO_SRV trong 1config).
#   ONECONFIG_GPG_PASSPHRASE=… bash scripts/mongo-migrate.sh [--stage-only] [source-uri]
#   source-uri mặc định mongodb://127.0.0.1:27099/?directConnection=true
#   (vd. mongod 5.0 chạy trên BẢN COPY của backup: mongod --dbpath <copy> --port 27099 --bind_ip 127.0.0.1)
# Cần: mongosh, mongodump, mongorestore (MongoDB Database Tools), gpg. Script GHI DB tạm omx__* vào nguồn → chỉ dùng bản copy.
# mongorestore không --drop: collection đã có trên Atlas sẽ báo trùng _id → xoá trên Atlas trước nếu muốn chạy lại.
set -euo pipefail
cd "$(dirname "$0")/.."
stage_only=0; [ "${1:-}" = "--stage-only" ] && { stage_only=1; shift; }
SRC="${1:-mongodb://127.0.0.1:27099/?directConnection=true}"
PFX=omx__
DBS=(access-service third-party-service user-service customer-service)

if [ -z "${ONECONFIG_GPG_PASSPHRASE:-}" ]; then read -rsp "Passphrase 1config: " ONECONFIG_GPG_PASSPHRASE; echo; fi
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
gpg -q --batch --pinentry-mode loopback --passphrase "$ONECONFIG_GPG_PASSPHRASE" -d 1config.tar.gpg | tar -xz -C "$tmp"
TENANTS_FILE="$tmp/1config/mongo/tenants.json"; [ -f "$TENANTS_FILE" ] || { echo "Thiếu 1config/mongo/tenants.json" >&2; exit 1; }
MONGO_SRV="$(sed -n 's/^MONGO_SRV=//p' "$tmp/1config/env/production.env" | tr -d '\r"'"'")"
[ -n "$MONGO_SRV" ] || { echo "Không có MONGO_SRV trong env/production.env" >&2; exit 1; }
export TENANTS_FILE MANIFEST_FILE="$tmp/manifest.json"

echo "1/4 Dựng DB tạm ${PFX}* trên nguồn"
mongosh "$SRC" --quiet --file scripts/mongo-stage.js
[ "$stage_only" = 1 ] && { cp "$MANIFEST_FILE" ./mongo-manifest.json; echo "→ mongo-manifest.json (dừng ở --stage-only)"; exit 0; }

echo "2/4 mongodump"
for d in "${DBS[@]}"; do mongodump --uri "$SRC" --db "$PFX$d" --gzip --archive="$tmp/$d.gz" --quiet; done

echo "3/4 mongorestore → Atlas (giữ tên DB gốc)"
for d in "${DBS[@]}"; do
  mongorestore --uri "$MONGO_SRV" --gzip --archive="$tmp/$d.gz" --nsFrom "$PFX$d.*" --nsTo "$d.*" --quiet
done

echo "4/4 Đối chiếu"
mongosh "$MONGO_SRV" --quiet --file scripts/mongo-verify.js
