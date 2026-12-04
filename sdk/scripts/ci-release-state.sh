#!/usr/bin/env bash
# =====================================================================================
#  ci-release-state.sh – phiên bản sdk-call hiện tại đã phát hành chưa (chạy từ gốc repo).
#
#    chưa có GitHub Release sdk-call-v<version>          → skip=false (build / deploy bình thường)
#    đã phát hành và sdk/call KHÔNG đổi so với tag đó    → skip=true  (thay đổi chỉ ở CI / cấu hình: bỏ qua, xanh)
#    đã phát hành nhưng sdk/call ĐÃ đổi                  → lỗi: tăng version + thêm mục CHANGELOG
#
#  Thay đổi ngoài sdk/call (scripts, 1config, firebase.json, site/) chỉ được deploy cùng phiên bản kế tiếp.
#  Env: GH_TOKEN, GITHUB_REPOSITORY. Ghi version=, skip= vào $GITHUB_OUTPUT (mặc định stdout).
# =====================================================================================
set -euo pipefail
OUT="${GITHUB_OUTPUT:-/dev/stdout}"
REPO="${GITHUB_REPOSITORY:?Thiếu GITHUB_REPOSITORY}"
v="$(node -p "require('./sdk/call/package.json').version")"
tag="sdk-call-v$v"
skip=false

if gh api "repos/$REPO/releases/tags/$tag" --silent 2>/dev/null; then
  git fetch -q --depth=1 origin "+refs/tags/$tag:refs/tags/$tag"
  if git diff --quiet "$tag" HEAD -- sdk/call; then
    skip=true
    echo "::notice::sdk-call $v đã phát hành và sdk/call không đổi – bỏ qua build / deploy (thay đổi chỉ ở CI / cấu hình)"
  else
    echo "::error::sdk-call $v đã phát hành nhưng sdk/call đã thay đổi – tăng version trong sdk/call/package.json và thêm mục CHANGELOG"
    exit 1
  fi
else
  echo "sdk-call $v chưa phát hành"
fi
{ echo "version=$v"; echo "skip=$skip"; } >> "$OUT"
