# Rules (bản nháp P0 – chưa publish)

| File | Đích | Cách publish |
|---|---|---|
| `firestore.rules` | Firestore `(default)` – gồm cả khối sdk demo + f-callbox (thay `sdk/firestore.rules`) | Console → Firestore → Rules, dán cả file |
| `database.rules.json` | RTDB `omnibox-515602-default-rtdb` (asia-southeast1) | Console → Realtime Database → Rules |

Cần kiểm trên Rules Playground / emulator trước khi publish (đặc biệt `auth.token.tenants[$t]` của RTDB).
Publish khi call.gcalls.co bắt đầu đọc/ghi trực tiếp (P1/P5).
