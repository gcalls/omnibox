#!/usr/bin/env bash
# =====================================================================================
#  play-promote.sh – đưa bản đã upload (versionCode) sang track production để Google duyệt rồi tự phát hành.
#  CI: merge vào main. AAB đã được upload lên track internal ở khâu merge vào test – không upload lại.
#  "Có gì mới": 1config/store/android/whatsnew/whatsnew-<locale> (scripts/release-notes.py).
#  App chưa phát hành lần nào → release chỉ được là draft (scripts/play-release-status.sh): bấm phát hành
#  bản đầu tiên trên Play Console; từ đó CI phát hành tự động.
#  Cách dùng:  bash scripts/play-promote.sh <versionCode> <versionName> [track=production]
# =====================================================================================
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
code="${1:?Thiếu versionCode}"; name="${2:?Thiếu versionName}"; track="${3:-production}"
source "$ROOT/1config/chplay/env.sh"
status="$(bash "$ROOT/scripts/play-release-status.sh")"
PLAY_TOKEN="$(play_token)"
API="$PLAY_API/$PLAY_PACKAGE_NAME"
call() {  # call <METHOD> <url> [json] → in JSON, thoát nếu lỗi
  local out; out="$(curl -gsS -X "$1" -H "Authorization: Bearer $PLAY_TOKEN" ${3:+-H "Content-Type: application/json" -d "$3"} "$2")"
  if echo "$out" | grep -q '"error"'; then echo "LỖI $1 ${2#$API}: $(echo "$out" | python3 -c 'import json,sys;print(json.load(sys.stdin)["error"]["message"])')" >&2; return 1; fi
  echo "$out"
}

edit="$(call POST "$API/edits" '{}' | python3 -c 'import json,sys;print(json.load(sys.stdin)["id"])')"
trap '[ -n "${committed:-}" ] || curl -gsS -X DELETE -H "Authorization: Bearer $PLAY_TOKEN" "$API/edits/$edit" >/dev/null 2>&1' EXIT

# Bản phải có sẵn trên Play (đã upload ở khâu test)
call GET "$API/edits/$edit/bundles" | python3 -I -c '
import json, sys
code = int(sys.argv[1])
if code not in [b.get("versionCode") for b in json.load(sys.stdin).get("bundles", [])]:
    sys.exit(f"versionCode {code} chưa có trên Google Play – merge vào test phải upload AAB trước")' "$code"

# Đã ở production rồi (chạy lại workflow main) → không làm gì
if call GET "$API/edits/$edit/tracks/$track" | python3 -I -c '
import json, sys
code = sys.argv[1]
sys.exit(0 if any(code in r.get("versionCodes", []) for r in json.load(sys.stdin).get("releases", [])) else 1)' "$code"; then
  echo "✔ versionCode $code đã có trên track $track – không đưa lại"; exit 0
fi

body="$(python3 -I - "$ROOT/1config/store/android/whatsnew" "$code" "$name" "$status" <<'PY'
import json, os, sys
d, code, name, status = sys.argv[1:5]
notes = []
if os.path.isdir(d):
    for f in sorted(os.listdir(d)):
        if f.startswith("whatsnew-"):
            notes.append({"language": f[len("whatsnew-"):], "text": open(os.path.join(d, f), encoding="utf-8").read().strip()[:500]})
rel = {"name": name, "versionCodes": [code], "status": status}
if notes:
    rel["releaseNotes"] = notes
print(json.dumps({"releases": [rel]}))
PY
)"
call PUT "$API/edits/$edit/tracks/$track" "$body" >/dev/null
call POST "$API/edits/$edit:commit" >/dev/null && committed=1
if [ "$status" = completed ]; then
  echo "✔ $name ($code) → $track: gửi Google duyệt, tự phát hành khi duyệt xong (Play Console → Tổng quan về xuất bản: tắt \"Xuất bản có quản lý\")"
else
  echo "::warning::$name ($code) → $track dạng NHÁP: app chưa phát hành lần nào – bấm phát hành bản đầu tiên trên Play Console"
fi
