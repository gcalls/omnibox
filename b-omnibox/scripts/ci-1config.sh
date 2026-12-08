#!/usr/bin/env bash
# CI b-omnibox: giải mã 1config.tar.gpg (passphrase = secret ONECONFIG_GPG_PASSPHRASE duy nhất)
#   bash scripts/ci-1config.sh --cloudrun <mode>   → 1config/, ghi cloudrun.env ra $GITHUB_OUTPUT, tạo /tmp/b-omnibox-env.yaml
#   bash scripts/ci-1config.sh --clean             → xoá 1config/ và file env tạm
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  --cloudrun)
    mode="${2:-production}"
    : "${ONECONFIG_GPG_PASSPHRASE:?thiếu secret ONECONFIG_GPG_PASSPHRASE}"
    rm -rf ./1config
    gpg -q --batch --pinentry-mode loopback --passphrase "$ONECONFIG_GPG_PASSPHRASE" -d 1config.tar.gpg | tar -xz
    while IFS='=' read -r k v; do
      [[ -z "$k" || "$k" == \#* ]] && continue
      echo "$(echo "$k" | tr 'A-Z' 'a-z')=$v" >> "${GITHUB_OUTPUT:-/dev/stdout}"
    done < 1config/cloudrun.env
    # env/<mode>.env → YAML cho gcloud run deploy --env-vars-file (bỏ PORT: Cloud Run tự đặt)
    python3 -I - "1config/env/$mode.env" /tmp/b-omnibox-env.yaml <<'PY'
import json, sys
out = []
for line in open(sys.argv[1], encoding="utf-8"):
    line = line.strip()
    if not line or line.startswith("#") or "=" not in line:
        continue
    k, v = line.split("=", 1)
    k = k.strip()
    if k == "PORT":
        continue
    v = v.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
        v = v[1:-1]
    out.append(f"{k}: {json.dumps(v)}")
open(sys.argv[2], "w", encoding="utf-8").write("\n".join(out) + "\n")
print(f"env: {len(out)} biến ({sys.argv[1].split('/')[-1]})")
PY
    ;;
  --clean)
    rm -rf ./1config
    rm -f /tmp/b-omnibox-env.yaml ;;
  *) echo "Dùng: $0 --cloudrun <mode> | --clean" >&2; exit 2 ;;
esac
