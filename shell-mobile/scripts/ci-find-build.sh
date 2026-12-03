#!/usr/bin/env bash
# =====================================================================================
#  ci-find-build.sh – tìm bản build trên nhánh dev ứng với mã nguồn hiện tại (build một lần, dùng lại).
#
#  Luồng: dev build (artifact) → merge test: tải artifact, upload store → merge main: nộp review build đó.
#  Bản build hợp lệ cho <platform> = lần chạy workflow shell-mobile gần nhất trên dev mà:
#    - job của nền tảng đó (Android / iOS) thành công, và
#    - mã nguồn nền tảng đó KHÔNG khác giữa commit của lần chạy và HEAD
#      (android: shell-mobile/src trừ src/ios, 1config.tar.gpg;
#       ios: shell-mobile/src trừ src/android, scripts/ios-build.sh, 1config.tar.gpg – như ci-detect-changes.sh).
#  So nội dung file, không so SHA: merge PR (Merge commit / Squash / Rebase) luôn tạo commit mới.
#
#  Cách dùng:  bash scripts/ci-find-build.sh <android|ios> [--artifact]
#    --artifact  bắt buộc artifact của nền tảng còn trên lần chạy đó (khâu test: cần tải bundle về upload)
#  Env: GH_TOKEN, GITHUB_REPOSITORY; DEV_BRANCH (mặc định dev); WORKFLOW (mặc định shell-mobile.yml)
#  Ghi run_id=, run_number=, sha=, artifact_id= vào $GITHUB_OUTPUT (mặc định stdout). Không thấy → lỗi.
# =====================================================================================
set -euo pipefail

platform="${1:?Thiếu nền tảng: android | ios}"
need_artifact=false; [ "${2:-}" = "--artifact" ] && need_artifact=true
OUT="${GITHUB_OUTPUT:-/dev/stdout}"
REPO="${GITHUB_REPOSITORY:?Thiếu GITHUB_REPOSITORY}"
DEV="${DEV_BRANCH:-dev}"
WF="${WORKFLOW:-shell-mobile.yml}"
ROOT="$(git rev-parse --show-toplevel)"

case "$platform" in
  android) job="Android (APK + AAB)"; artifact="shell-mobile-android"; skip="shell-mobile/src/ios/" ;;
  ios)     job="iOS (IPA)";           artifact="shell-mobile-ios";     skip="shell-mobile/src/android/" ;;
  *) echo "Nền tảng không hợp lệ: $platform" >&2; exit 2 ;;
esac

# Mã nguồn nền tảng có khác giữa <sha> và HEAD không (0 = giống)
differs() {
  git -C "$ROOT" cat-file -e "$1^{commit}" 2>/dev/null || git -C "$ROOT" fetch -q origin "$1" 2>/dev/null || return 0
  local f
  while IFS= read -r f; do
    [ -n "$f" ] || continue
    case "$f" in
      "$skip"*) ;;                                            # nền tảng kia
      shell-mobile/scripts/ios-build.sh) [ "$platform" = ios ] && return 0 ;;
      *) return 0 ;;
    esac
  done < <(git -C "$ROOT" diff --name-only "$1" HEAD -- shell-mobile/src shell-mobile/1config.tar.gpg shell-mobile/scripts/ios-build.sh)
  return 1
}

runs="$(gh run list -R "$REPO" --workflow "$WF" --branch "$DEV" --status completed --limit 50 \
          --json databaseId,number,headSha --jq '.[] | "\(.databaseId) \(.number) \(.headSha)"')"
while read -r id num sha; do
  [ -n "$id" ] || continue
  ok="$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq ".jobs[] | select(.name == \"$job\") | .conclusion" | head -n1)"
  [ "$ok" = success ] || continue
  differs "$sha" && continue
  art=""
  if $need_artifact; then
    art="$(gh api "repos/$REPO/actions/runs/$id/artifacts" \
             --jq ".artifacts[] | select(.name == \"$artifact\" and .expired == false) | .id" | head -n1)"
    [ -n "$art" ] || { echo "Lần chạy #$num (${sha::7}) khớp mã nguồn nhưng artifact $artifact đã xoá/hết hạn – bỏ qua"; continue; }
  fi
  echo "✔ $platform: dùng build của lần chạy dev #$num (${sha::7})"
  { echo "run_id=$id"; echo "run_number=$num"; echo "sha=$sha"; echo "artifact_id=$art"; } >> "$OUT"
  exit 0
done <<< "$runs"

echo "::error::Không có bản build $platform thành công trên nhánh $DEV khớp mã nguồn hiện tại – đẩy lên $DEV (hoặc chạy lại workflow trên $DEV) rồi merge lại"
exit 1
