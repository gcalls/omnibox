#!/usr/bin/env bash
# =====================================================================================
#  ci-find-build.sh – tìm bản build callbox trên nhánh dev ứng với mã nguồn f-callbox/ hiện tại (build một lần).
#  Hợp lệ = lần chạy f-callbox.yml gần nhất trên dev có job "Build callbox" thành công và cây f-callbox/ của commit
#  đó TRÙNG HỆT cây f-callbox/ của HEAD (git tree hash – merge PR tạo commit mới nhưng nội dung không đổi).
#    bash f-callbox/scripts/ci-find-build.sh [--artifact]   (--artifact: artifact "callbox" phải còn)
#  Env: GH_TOKEN, GITHUB_REPOSITORY. Ghi run_id=, run_number=, sha=, artifact_id=, tree= vào $GITHUB_OUTPUT.
# =====================================================================================
set -euo pipefail
need_artifact=false; [ "${1:-}" = "--artifact" ] && need_artifact=true
OUT="${GITHUB_OUTPUT:-/dev/stdout}"
REPO="${GITHUB_REPOSITORY:?Thiếu GITHUB_REPOSITORY}"
want="$(git rev-parse HEAD:f-callbox)"

runs="$(gh run list -R "$REPO" --workflow f-callbox.yml --branch dev --status completed --limit 50 \
          --json databaseId,number,headSha --jq '.[] | "\(.databaseId) \(.number) \(.headSha)"')"
while read -r id num sha; do
  [ -n "$id" ] || continue
  git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch -q origin "$sha" 2>/dev/null || continue
  [ "$(git rev-parse "$sha:f-callbox" 2>/dev/null || true)" = "$want" ] || continue
  ok="$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq '.jobs[] | select(.name == "Build callbox") | .conclusion' | head -n1)"
  [ "$ok" = success ] || continue
  art=""
  if $need_artifact; then
    art="$(gh api "repos/$REPO/actions/runs/$id/artifacts" --jq '.artifacts[] | select(.name == "callbox" and .expired == false) | .id' | head -n1)"
    [ -n "$art" ] || { echo "Lần chạy #$num (${sha::7}) khớp mã nguồn nhưng artifact callbox đã xoá/hết hạn – bỏ qua"; continue; }
  fi
  echo "✔ callbox: dùng build của lần chạy dev #$num (${sha::7})"
  { echo "run_id=$id"; echo "run_number=$num"; echo "sha=$sha"; echo "artifact_id=$art"; echo "tree=$want"; } >> "$OUT"
  exit 0
done <<< "$runs"
echo "::error::Không có bản build callbox thành công trên dev khớp mã nguồn f-callbox/ hiện tại – merge PR vào dev rồi thử lại"
exit 1
