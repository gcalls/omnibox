#!/usr/bin/env python3
"""ios_testflight.py – chuẩn bị build TestFlight cho tester NỘI BỘ (CI: merge vào test), không fastlane.

  1. Chờ build <version> (<build>) vừa upload xử lý xong trên App Store Connect
  2. Khai báo không dùng mã hoá ngoài miễn trừ (khớp ITSAppUsesNonExemptEncryption = NO)
  3. Ghi "What to Test" (en-US, vi)
Tester nội bộ (nhóm internal, hasAccessToAllBuilds) nhận build ngay, không review. Không có tester ngoài /
link công khai: merge vào main nộp thẳng App Store Review với chính build này (scripts/ios_submit.py).
Cách dùng:  python3 -I scripts/ios_testflight.py --version 1.0.7 --build 42 [--timeout 2700]
"""
import argparse, os, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import store_sync_ios as s  # noqa: E402  (dùng chung token, call(), IOS_ENV)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True)
    ap.add_argument("--build", required=True)
    ap.add_argument("--timeout", type=int, default=2700)
    a = ap.parse_args()
    app_id = s.call("GET", f"/v1/apps?filter[bundleId]={s.IOS_ENV['APP_ID']}")["data"][0]["id"]

    # 1. Chờ build xử lý xong
    deadline, build = time.time() + a.timeout, None
    while time.time() < deadline:
        found = s.call("GET", f"/v1/builds?filter[app]={app_id}&filter[version]={a.build}"
                              f"&filter[preReleaseVersion.version]={a.version}&limit=1")["data"]
        state = found[0]["attributes"]["processingState"] if found else "CHƯA THẤY"
        print(f"Build {a.version} ({a.build}): {state}", flush=True)
        if state == "VALID":
            build = found[0]; break
        if state in ("FAILED", "INVALID"):
            sys.exit(f"Apple từ chối build {a.version} ({a.build}): {state}")
        time.sleep(60)
    if not build:
        sys.exit("Hết thời gian chờ Apple xử lý build")
    bid = build["id"]

    # 2. Mã hoá
    if build["attributes"].get("usesNonExemptEncryption") is None:
        s.call("PATCH", f"/v1/builds/{bid}", {"data": {"type": "builds", "id": bid,
               "attributes": {"usesNonExemptEncryption": False}}})

    # 3. What to Test: ghi chú phát hành (scripts/release-notes.py ghi vào 1config/store/ios/<locale>/release_notes.txt)
    sha = os.environ.get("GITHUB_SHA", "")[:7]
    notes = {}
    for loc, label in (("en-US", "build"), ("vi", "bản build")):
        f = os.path.join(s.STORE, "ios", loc, "release_notes.txt")
        body = open(f, encoding="utf-8").read().strip() if os.path.isfile(f) else f"Omnibox {a.version}"
        notes[loc] = f"{body}\n\n({label} {a.build} {sha})".strip()
    have = {x["attributes"]["locale"]: x["id"] for x in s.call("GET", f"/v1/builds/{bid}/betaBuildLocalizations")["data"]}
    for loc, text in notes.items():
        try:
            if loc in have:
                s.call("PATCH", f"/v1/betaBuildLocalizations/{have[loc]}", {"data": {"type": "betaBuildLocalizations",
                       "id": have[loc], "attributes": {"whatsNew": text}}})
            else:
                s.call("POST", "/v1/betaBuildLocalizations", {"data": {"type": "betaBuildLocalizations",
                       "attributes": {"locale": loc, "whatsNew": text}, "relationships": {"build": s.rel("builds", bid)}}})
        except RuntimeError as e:
            print(f"  (bỏ qua What to Test {loc}: {e})")

    print(f"✔ {a.version} ({a.build}) sẵn sàng cho tester nội bộ TestFlight (không review)")


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as e:
        sys.exit(f"LỖI App Store Connect: {e}")
