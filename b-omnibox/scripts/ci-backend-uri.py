#!/usr/bin/env python3
"""Đọc JSON của `firebase apphosting:backends:list --json` từ stdin, in URL https của backend <id>.
Thoát 1 nếu không có backend đó (dùng cho bước "tạo nếu chưa có")."""
import json, sys

want = sys.argv[1]
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(1)

def walk(x):
    if isinstance(x, dict):
        name = str(x.get("name", ""))
        if name.endswith("/backends/" + want):
            yield x
        for v in x.values():
            yield from walk(v)
    elif isinstance(x, list):
        for v in x:
            yield from walk(v)

for b in walk(data):
    uri = b.get("uri") or b.get("url") or ""
    if uri and not uri.startswith("http"):
        uri = "https://" + uri
    print(uri)
    sys.exit(0)
sys.exit(1)
