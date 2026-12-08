#!/usr/bin/env bash
# =====================================================================================
#  ci-find-run.sh – cổng cây mã nguồn cho b-omnibox (App Hosting tự build từ source nên không dùng lại artifact).
#  Tìm lần chạy b-omnibox.yml thành công trên <branch> có job <job> thành công và cây b-omnibox/ của commit đó
#  TRÙNG HỆT cây b-omnibox/ của HEAD (merge PR tạo commit mới nhưng nội dung không đổi).
#    bash b-omnibox/scripts/ci-find-run.sh <branch> "<job name>"
#    vd. test cần:  dev  "Build + smoke (local)"
#        main cần:  test "Deploy test (b-omnibox-test)"
#  Env: GH_TOKEN, GITHUB_REPOSITORY. Ghi run_id=, run_number=, sha=, tree= vào $GITHUB_OUTPUT.
# =====================================================================================
set -euo pipefail
branch="${1:?branch}"; job="${2:?job name}"
OUT="${GITHUB_OUTPUT:-/dev/stdout}"
REPO="${GITHUB_REPOSITORY:?Thiếu GITHUB_REPOSITORY}"
want="$(git rev-parse HEAD:b-omnibox)"

runs="$(gh run list -R "$REPO" --workflow b-omnibox.yml --branch "$branch" --status completed --limit 50 \
          --json databaseId,number,headSha --jq '.[] | "\(.databaseId) \(.number) \(.headSha)"')"
while read -r id num sha; do
  [ -n "$id" ] || continue
  git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch -q origin "$sha" 2>/dev/null || continue
  [ "$(git rev-parse "$sha:b-omnibox" 2>/dev/null || true)" = "$want" ] || continue
  ok="$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq ".jobs[] | select(.name == \"$job\") | .conclusion" | head -n1)"
  [ "$ok" = success ] || continue
  echo "✔ b-omnibox: cây mã nguồn đã qua \"$job\" ở $branch #$num (${sha::7})"
  { echo "run_id=$id"; echo "run_number=$num"; echo "sha=$sha"; echo "tree=$want"; } >> "$OUT"
  exit 0
done <<< "$runs"
echo "::error::Chưa có lần chạy \"$job\" thành công trên $branch khớp cây b-omnibox/ hiện tại – merge vào $branch trước"
exit 1
