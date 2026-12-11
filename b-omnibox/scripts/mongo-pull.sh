#!/usr/bin/env bash
# CHẠY TRÊN LAPTOP (Mongo cũ chỉ whitelist IP laptop). Kéo bản mới của 4 DB omnibox cần từ Mongo cũ về mongod LOCAL.
# Chỉ ĐỌC Mongo cũ (mongodump). Không đụng customer-service.
#   ONECONFIG_GPG_PASSPHRASE=… bash scripts/mongo-pull.sh [local-uri]
#   local-uri mặc định mongodb://127.0.0.1:27099/?directConnection=true
#   (mongod local: mongod --dbpath ~/omx-local --port 27099 --bind_ip 127.0.0.1   hoặc
#    docker run -d --name omx-local -p 127.0.0.1:27099:27017 mongo:5.0)
# Sau đó: bash scripts/mongo-migrate.sh --all-tenants --drop   (NOW=now AGENTLOG_DAYS=… tuỳ chọn) – xem note.md §14.
set -euo pipefail
cd "$(dirname "$0")/.."
DST="${1:-mongodb://127.0.0.1:27099/?directConnection=true}"
DBS=(access-service third-party-service user-service record-service)

if [ -z "${ONECONFIG_GPG_PASSPHRASE:-}" ]; then read -rsp "Passphrase 1config: " ONECONFIG_GPG_PASSPHRASE; echo; fi
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
gpg -q --batch --pinentry-mode loopback --passphrase "$ONECONFIG_GPG_PASSPHRASE" -d 1config.tar.gpg | tar -xz -C "$tmp"
OLD="$(sed -n 's/^MONGO_SRV_LEGACY=//p' "$tmp/1config/env/production.env" | tr -d '\r"'"'")"
[ -n "$OLD" ] || { echo "Không có MONGO_SRV_LEGACY trong env/production.env" >&2; exit 1; }

echo "0/3 Kiểm tra kết nối Mongo cũ (IP laptop phải nằm trong whitelist)"
mongosh "$OLD" --quiet --eval 'print("ok · " + db.getSiblingDB("access-service").getCollection("callcenter").countDocuments() + " tổng đài")'

echo "1/3 mongodump từ Mongo cũ (chỉ đọc)"
for d in "${DBS[@]}"; do mongodump --uri "$OLD" --db "$d" --gzip --archive="$tmp/$d.gz" --readPreference=secondaryPreferred --quiet; done

echo "2/3 mongorestore → mongod local (thay DB cùng tên)"
for d in "${DBS[@]}"; do mongorestore --uri "$DST" --gzip --archive="$tmp/$d.gz" --nsInclude "$d.*" --drop --quiet; done

echo "3/3 Mốc dữ liệu"
mongosh "$DST" --quiet --eval '
  ["access-service","third-party-service","user-service","record-service"].forEach(n=>{ const x=db.getSiblingDB(n);
    print(n + ": " + x.getCollectionNames().length + " collection") });
  print("pull lúc " + new Date().toISOString())'
echo "Xong. Dump tạm đã xoá; dữ liệu nằm trong mongod local."
