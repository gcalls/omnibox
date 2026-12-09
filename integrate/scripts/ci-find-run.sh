#!/usr/bin/env bash
# =====================================================================================
#  ci-find-run.sh – cổng cây mã nguồn cho integrate.
#  Tìm lần chạy integrate.yml thành công trên <branch> có job <job> thành công và cây integrate/ của commit đó
#  TRÙNG HỆT cây integrate/ của HEAD (merge PR tạo commit mới nhưng nội dung không đổi).
#    bash integrate/scripts/ci-find-run.sh <branch> "<job name>"
#    vd. test cần:  dev  "Build + deploy dev (integrate-dev)"
#        main cần:  test "Deploy test (integrate-test)"
#  Env: GH_TOKEN, GITHUB_REPOSITORY. Ghi run_id=, run_number=, sha=, tree= vào $GITHUB_OUTPUT.
# =====================================================================================
set -euo pipefail
branch="${1:?branch}"; job="${2:?job name}"
OUT="${GITHUB_OUTPUT:-/dev/stdout}"
REPO="${GITHUB_REPOSITORY:?Thiếu GITHUB_REPOSITORY}"
want="$(git rev-parse HEAD:integrate)"

runs="$(gh run list -R "$REPO" --workflow integrate.yml --branch "$branch" --status completed --limit 50 \
          --json databaseId,number,headSha --jq '.[] | "\(.databaseId) \(.number) \(.headSha)"')"
while read -r id num sha; do
  [ -n "$id" ] || continue
  git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch -q origin "$sha" 2>/dev/null || continue
  [ "$(git rev-parse "$sha:integrate" 2>/dev/null || true)" = "$want" ] || continue
  ok="$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq ".jobs[] | select(.name == \"$job\") | .conclusion" | head -n1)"
  [ "$ok" = success ] || continue
  echo "✔ integrate: cây mã nguồn đã qua \"$job\" ở $branch #$num (${sha::7})"
  { echo "run_id=$id"; echo "run_number=$num"; echo "sha=$sha"; echo "tree=$want"; } >> "$OUT"
  exit 0
done <<< "$runs"
echo "::error::Chưa có lần chạy \"$job\" thành công trên $branch khớp cây integrate/ hiện tại – merge vào $branch trước"
exit 1
