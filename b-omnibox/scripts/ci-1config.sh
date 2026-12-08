#!/usr/bin/env bash
# CI b-omnibox: giải mã 1config.tar.gpg (passphrase = secret ONECONFIG_GPG_PASSPHRASE duy nhất)
#   bash scripts/ci-1config.sh --apphosting <mode> [backend]  → 1config/, ghi apphosting.env ra $GITHUB_OUTPUT
#                                                    (backend_id = [backend] nếu có, vd. b-omnibox-test),
#                                                    sinh apphosting.yaml (env từ 1config/env/<mode>.env, KHÔNG commit)
#   bash scripts/ci-1config.sh --decrypt             → chỉ giải mã 1config/
#   bash scripts/ci-1config.sh --clean               → xoá 1config/ và apphosting.yaml đã sinh
set -euo pipefail
cd "$(dirname "$0")/.."

decrypt() {
  : "${ONECONFIG_GPG_PASSPHRASE:?thiếu secret ONECONFIG_GPG_PASSPHRASE}"
  rm -rf ./1config
  gpg -q --batch --pinentry-mode loopback --passphrase "$ONECONFIG_GPG_PASSPHRASE" -d 1config.tar.gpg | tar -xz
}

case "${1:-}" in
  --decrypt) decrypt ;;
  --apphosting)
    mode="${2:-production}"; backend="${3:-}"
    decrypt
    while IFS='=' read -r k v; do
      [[ -z "$k" || "$k" == \#* ]] && continue
      [[ "$k" == BACKEND_ID && -n "$backend" ]] && v="$backend"
      echo "$(echo "$k" | tr 'A-Z' 'a-z')=$v" >> "${GITHUB_OUTPUT:-/dev/stdout}"
    done < 1config/apphosting.env
    # apphosting.yaml: runConfig từ apphosting.env, env từ env/<mode>.env (bỏ PORT – App Hosting tự đặt)
    python3 -I - 1config/apphosting.env "1config/env/$mode.env" apphosting.yaml <<'PY'
import json, sys
def load(p):
    d = {}
    for line in open(p, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        v = v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
            v = v[1:-1]
        d[k.strip()] = v
    return d
cfg, env = load(sys.argv[1]), load(sys.argv[2])
env.pop("PORT", None)
out = [
    "# SINH TỰ ĐỘNG bởi scripts/ci-1config.sh – chứa bí mật, KHÔNG commit",
    "runConfig:",
    f"  minInstances: {int(cfg.get('MIN_INSTANCES', 0))}",
    f"  maxInstances: {int(cfg.get('MAX_INSTANCES', 3))}",
    f"  cpu: {int(cfg.get('CPU', 1))}",
    f"  memoryMiB: {int(cfg.get('MEMORY_MIB', 512))}",
    f"  concurrency: {int(cfg.get('CONCURRENCY', 80))}",
    "scripts:",
    "  runCommand: node index.js",
    "env:",
]
for k, v in env.items():
    out += [f"  - variable: {k}", f"    value: {json.dumps(v)}", "    availability: [RUNTIME]"]
open(sys.argv[3], "w", encoding="utf-8").write("\n".join(out) + "\n")
print(f"apphosting.yaml: {len(env)} biến env ({sys.argv[2].split('/')[-1]})")
PY
    ;;
  --clean)
    rm -rf ./1config
    rm -f apphosting.yaml ;;
  *) echo "Dùng: $0 --apphosting <mode> | --decrypt | --clean" >&2; exit 2 ;;
esac
