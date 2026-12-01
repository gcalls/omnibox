#!/usr/bin/env python3
"""ios_version_open.py – kiểm tra sớm (trước khi build iOS) phiên bản còn nhận build mới trên App Store Connect.

Apple đóng "train" của một phiên bản khi phiên bản đó đã được duyệt/phát hành: mọi build mới cùng
CFBundleShortVersionString bị từ chối khi upload (lỗi 90062 / 90186 "train version is closed"), kể cả build cho
TestFlight. Script dừng job ngay (thay vì build ~10 phút rồi mới lỗi) và nhắc tăng "version" trong src/package.json.
Cách dùng:  python3 -I scripts/ios_version_open.py --version 1.0.5
"""
import argparse, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import store_sync_ios as s  # noqa: E402

CLOSED = ("READY_FOR_SALE", "READY_FOR_DISTRIBUTION", "PENDING_DEVELOPER_RELEASE", "PENDING_APPLE_RELEASE",
          "PROCESSING_FOR_APP_STORE", "PROCESSING_FOR_DISTRIBUTION", "ACCEPTED", "REPLACED_WITH_NEW_VERSION")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--version", required=True)
    a = ap.parse_args()
    app_id = s.call("GET", f"/v1/apps?filter[bundleId]={s.IOS_ENV['APP_ID']}")["data"][0]["id"]
    vers = s.call("GET", f"/v1/apps/{app_id}/appStoreVersions?filter[platform]=IOS"
                         f"&filter[versionString]={a.version}&limit=5")["data"]
    closed = [v["attributes"]["appStoreState"] for v in vers if v["attributes"]["appStoreState"] in CLOSED]
    if closed:
        print(f"::error::Phiên bản iOS {a.version} đã được Apple duyệt/phát hành ({closed[0]}) – Apple không nhận build "
              f"mới cho phiên bản này. Tăng \"version\" trong shell-mobile/src/package.json (Android dùng cùng phiên bản) "
              f"và thêm mục tương ứng vào RELEASE_NOTES.md.")
        sys.exit(1)
    print(f"✔ Phiên bản iOS {a.version} còn nhận build mới")


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as e:
        print(f"::warning::Không kiểm tra được phiên bản trên App Store Connect: {e} – vẫn build")
