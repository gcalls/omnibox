#!/usr/bin/env bash
# =====================================================================================
#  ci-find-build.sh – tìm bản build sdk-call trên nhánh dev ứng với mã nguồn hiện tại (build một lần, dùng lại).
#
#  Bản build hợp lệ = lần chạy workflow sdk.yml gần nhất trên dev mà:
#    - job "Build sdk-call" thành công, và
#    - cây thư mục sdk/ của commit lần chạy TRÙNG HỆT cây sdk/ của HEAD (git tree hash) –
#      merge PR (Merge / Squash / Rebase) tạo commit mới nhưng nội dung sdk/ không đổi.
#
#  Cách dùng:  bash sdk/scripts/ci-find-build.sh [--artifact]
#    --artifact  bắt buộc artifact "sdk-call" của lần chạy đó còn tồn tại (khâu test cần tải zip về)
#  Env: GH_TOKEN, GITHUB_REPOSITORY; DEV_BRANCH (mặc định dev); WORKFLOW (mặc định sdk.yml)
#  Ghi run_id=, run_number=, sha=, artifact_id=, tree= vào $GITHUB_OUTPUT (mặc định stdout). Không thấy → lỗi.
# =====================================================================================
set -euo pipefail

need_artifact=false; [ "${1:-}" = "--artifact" ] && need_artifact=true
OUT="${GITHUB_OUTPUT:-/dev/stdout}"
REPO="${GITHUB_REPOSITORY:?Thiếu GITHUB_REPOSITORY}"
DEV="${DEV_BRANCH:-dev}"
WF="${WORKFLOW:-sdk.yml}"
JOB="Build sdk-call"
ARTIFACT="sdk-call"
want="$(git rev-parse HEAD:sdk)"

runs="$(gh run list -R "$REPO" --workflow "$WF" --branch "$DEV" --status completed --limit 50 \
          --json databaseId,number,headSha --jq '.[] | "\(.databaseId) \(.number) \(.headSha)"')"
while read -r id num sha; do
  [ -n "$id" ] || continue
  git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch -q origin "$sha" 2>/dev/null || continue
  [ "$(git rev-parse "$sha:sdk" 2>/dev/null || true)" = "$want" ] || continue
  ok="$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq ".jobs[] | select(.name == \"$JOB\") | .conclusion" | head -n1)"
  [ "$ok" = success ] || continue
  art=""
  if $need_artifact; then
    art="$(gh api "repos/$REPO/actions/runs/$id/artifacts" \
             --jq ".artifacts[] | select(.name == \"$ARTIFACT\" and .expired == false) | .id" | head -n1)"
    [ -n "$art" ] || { echo "Lần chạy #$num (${sha::7}) khớp mã nguồn nhưng artifact $ARTIFACT đã xoá/hết hạn – bỏ qua"; continue; }
  fi
  echo "✔ sdk-call: dùng build của lần chạy dev #$num (${sha::7})"
  { echo "run_id=$id"; echo "run_number=$num"; echo "sha=$sha"; echo "artifact_id=$art"; echo "tree=$want"; } >> "$OUT"
  exit 0
done <<< "$runs"

echo "::error::Không có bản build sdk-call thành công trên nhánh $DEV khớp mã nguồn sdk/ hiện tại – merge PR vào $DEV (hoặc chạy lại workflow sdk trên $DEV) rồi thử lại"
exit 1
