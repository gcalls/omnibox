# b-omnibox – ghi chú làm việc localhost: chọn collection Mongo

Mục tiêu: phân tích **m-access-service, b-filter-service, b-command-service, b-record-service** để chọn đúng các
collection Mongo mà **f-callbox** cần (qua `m-mobile-service` + `m-integrate-service`, nay gộp thành `b-omnibox`),
rồi chỉ chuyển những collection đó sang **Mongo Atlas** (cluster `gcalls`, gói Free **512 MB**).

```
f-callbox ──HTTP──► b-omnibox ( mobile/  +  integrate/ )
                       │  access.request({url, method})          ← hiện tại: gọi qua m-access-service
                       ▼
              m-access-service ──► b-filter / b-command / b-record ? ──► Mongo cũ (bfcplatform, ~8 GB)
                                                                              │ chỉ chuyển collection cần
                                                                              ▼
                                                              Mongo Atlas gcalls (512 MB, asia-southeast1)
```

---

## 1. Chuẩn bị máy

| Công cụ | Ghi chú |
|---|---|
| Node 20, npm | chạy b-omnibox |
| gpg | giải mã `1config.tar.gpg` (passphrase như CI) |
| `mongosh`, MongoDB Database Tools (`mongodump`, `mongorestore`) | đọc + chuyển dữ liệu |
| IP máy được whitelist | Mongo cũ (bfcplatform) **và** Atlas (hiện có `115.79.229.200/32`) |

```bash
git switch dev-1.0.0-backend && cd b-omnibox
gpg --batch --pinentry-mode loopback --passphrase '<passphrase>' -d 1config.tar.gpg | tar -xz   # → 1config/ (đã .gitignore)
bash 1config/cp.sh local                     # → .env  (production: bash 1config/cp.sh production)
npm ci                                        # root + integrate/ + mobile/
npm start                                     # http://localhost:8080/healthz
```

- `1config/env/production.env`: `MONGO_SRV` = **Atlas**, `MONGO_SRV_LEGACY` = **Mongo cũ** (bfcplatform),
  `ACCESS_SERVICE_*` = m-access-service (production đang là `http://localhost:4000/api/v1` → chạy m-access-service
  local ở cổng 4000 để b-omnibox gọi được như cũ).
- Không commit: `.env`, `1config/`, `apphosting.yaml`, `mongo-schema*.md` (có thể chứa tên khách hàng).
- Đường dẫn: `/{sip domain}/mobile/*` (mobile – đang trả 503 chờ Firebase Auth), `/{sip domain}/*` và `/*` (integrate).

Các repo cần phân tích (clone cạnh `omnibox/`, chỉ đọc):

```
~/gcalls/
 ├─ omnibox/                (repo này)
 ├─ m-access-service/
 ├─ b-filter-service/
 ├─ b-command-service/
 └─ b-record-service/
```

---

## 2. f-callbox cần gì (điểm xuất phát)

`f-callbox/src/services/gcalls.service.tsx` gọi `mobileDomain` (= mobile.gcalls.co → nay b-omnibox `/{sip}/mobile`):

| f-callbox gọi | Dùng cho | Loại |
|---|---|---|
| `POST /signin`, `GET /session`, `POST /signout`, `/fogetPasswordKeycloak` | đăng nhập (Keycloak) → **Firebase Auth** | 0 – bỏ |
| `PUT /agent/status` | Ready / Break / DND | 1 – hoạt động |
| `POST /calllog`, `GET /calllogs/phone/{phone}`, `GET /activities?…` | lịch sử cuộc gọi | 1 – hoạt động |
| `GET /contacts/search?q=&on=phone&mode=exact`, `POST/PUT /contact`, `/contact/{id}/activity`, `/contactgroup/{id}/contacts` | danh bạ, popup khách | 1 – hoạt động |
| `GET /templates/all` | mẫu SMS/ghi chú | 2 – cấu hình |
| `/integration/{id}/endpoint/{name}`, `/integration/(iris/endpoint/)send_sms_iris`, `/vietguy/sms` | gọi CRM / SMS qua integrator | 2 – cấu hình |

> Quyết định đã chốt: **loại 1** (hoạt động theo số điện thoại / danh bạ / user) KHÔNG lưu thẳng – đẩy qua
> "integrator GCALLS" (đối xử như Hubspot). **Loại 2** (cấu hình integrator, endpoint, token) đọc/ghi Mongo trực tiếp,
> sau này chuyển Firestore. → Collection cần chuyển sang Atlas trước hết là **loại 2**.

---

## 3. b-omnibox đang gọi m-access-service những gì

Liệt kê từ code (`access.request({ url, method })`, `{}` = tham số; `versionApi` → nhánh URL cuối):

| Method | URL m-access-service | File (b-omnibox/) |
|---|---|---|
| GET | `` | integrate/route/api/integrator.js, integrate/route/api/nexmo.js, integrate/route/index.js, mobile/middleware/auth.js, mobile/route/call_log.js, mobile/route/unauthenticated/nexmo.js |
| GET | `/callcenter/{}/activities` | integrate/lib/restore3rd.js, mobile/route/activity.js, mobile/route/call_log.js |
| POST | `/callcenter/{}/activities` | mobile/route/call_log.js |
| GET | `/callcenter/{}/activity/{}` | mobile/route/call_log.js |
| DELETE | `/callcenter/{}/activity/{}/tags` | mobile/route/activity.js |
| POST | `/callcenter/{}/activity/{}/tags` | mobile/route/activity.js |
| GET | `/callcenter/{}/agent/{}` | mobile/lib/pubsub.js, mobile/route/activity.js |
| GET | `/callcenter/{}/agents/all` | integrate/lib/integrator.js, integrate/route/third-party/fpt.js, integrate/route/third-party/hubspot.js, integrate/route/third-party/integrator.js, integrate/route/third-party/mio.js, integrate/route/third-party/nexmo.js, integrate/route/third-party/nhanh.js, integrate/route/third-party/sapo.js, integrate/route/third-party/vietguy.js, mobile/route/activity.js, mobile/route/agent.js |
| POST | `/callcenter/{}/calllog` | mobile/route/call_log.js, mobile/route/unauthenticated/calllog.js |
| POST | `/callcenter/{}/contact` | integrate/route/api/nexmo.js, mobile/route/contact.js |
| DELETE | `/callcenter/{}/contact/{}` | mobile/route/contact.js |
| GET | `/callcenter/{}/contact/{}` | mobile/route/activity.js, mobile/route/contact.js |
| PUT | `/callcenter/{}/contact/{}` | mobile/route/contact.js |
| GET | `/callcenter/{}/contact/{}/activities` | integrate/route/api/nexmo.js, mobile/route/activity.js |
| POST | `/callcenter/{}/contact/{}/activity` | integrate/route/api/nexmo.js, mobile/route/activity.js |
| DELETE | `/callcenter/{}/contact/{}/activity/{}` | mobile/route/activity.js |
| GET | `/callcenter/{}/contact/{}/activity/{}` | mobile/route/activity.js |
| PUT | `/callcenter/{}/contact/{}/activity/{}` | mobile/route/activity.js |
| GET | `/callcenter/{}/contactfields/all` | mobile/route/contact_field.js |
| DELETE | `/callcenter/{}/contactgroup/{}/contacts` | mobile/route/contact_group.js |
| GET | `/callcenter/{}/contactgroup/{}/contacts` | mobile/route/contact_group.js |
| POST | `/callcenter/{}/contactgroup/{}/contacts` | mobile/route/contact_group.js |
| GET | `/callcenter/{}/contactgroup/{}/contacts/search` | mobile/route/contact_group.js |
| GET | `/callcenter/{}/contactgroups` | mobile/route/contact_group.js |
| GET | `/callcenter/{}/contactgroups/search` | mobile/route/contact_group.js |
| GET | `/callcenter/{}/contacts` | mobile/route/contact.js |
| GET | `/callcenter/{}/contacts/search` | mobile/route/call_log.js, mobile/route/contact.js, mobile/route/unauthenticated/calllog.js |
| POST | `/callcenter/{}/fpt` | integrate/route/third-party/fpt.js |
| POST | `/callcenter/{}/hubspot` | integrate/route/third-party/hubspot.js |
| GET | `/callcenter/{}/integrator` | mobile/lib/pubsub.js |
| POST | `/callcenter/{}/integrator` | integrate/route/authorize.js, integrate/route/third-party/integrator.js |
| POST | `/callcenter/{}/mio` | integrate/route/third-party/mio.js |
| POST | `/callcenter/{}/nexmo` | integrate/route/third-party/nexmo.js |
| POST | `/callcenter/{}/nhanh` | integrate/route/third-party/nhanh.js |
| POST | `/callcenter/{}/phone` | integrate/route/api/nexmo.js |
| GET | `/callcenter/{}/phone/{}/activities` | mobile/route/call_log.js |
| POST | `/callcenter/{}/sapo` | integrate/route/third-party/sapo.js |
| GET | `/callcenter/{}/sipaccount/{}` | mobile/lib/pubsub.js |
| POST | `/callcenter/{}/template` | mobile/route/template.js |
| DELETE | `/callcenter/{}/template/{}` | mobile/route/template.js |
| GET | `/callcenter/{}/template/{}` | mobile/route/template.js |
| GET | `/callcenter/{}/templates/all` | mobile/route/template.js |
| POST | `/callcenter/{}/vietguy` | integrate/route/third-party/vietguy.js |
| GET | `/callcenters` | integrate/lib/restore3rd.js |
| POST | `/confirm` | mobile/route/session.js |
| DELETE | `/fpt/{}` | integrate/route/third-party/fpt.js |
| GET | `/fpt/{}` | integrate/lib/fpt.js, integrate/route/third-party/fpt.js |
| PUT | `/fpt/{}` | integrate/lib/fpt.js, integrate/route/third-party/fpt.js |
| GET | `/fpts` | integrate/lib/fpt.js, integrate/route/index.js |
| DELETE | `/hubspot/{}` | integrate/route/third-party/hubspot.js |
| GET | `/hubspot/{}` | integrate/lib/hubspot.js, integrate/lib/schedule.js, integrate/route/third-party/hubspot.js |
| PUT | `/hubspot/{}` | integrate/lib/hubspot.js, integrate/lib/schedule.js, integrate/route/third-party/hubspot.js |
| GET | `/hubspots` | integrate/lib/schedule.js, integrate/route/index.js |
| POST | `/integration/endpoint` | integrate/route/index.js |
| GET | `/integration/endpoint/name/{}` | integrate/lib/integrator.js, integrate/route/api/integrator.js |
| DELETE | `/integration/endpoint/{}` | integrate/route/index.js |
| PUT | `/integration/endpoint/{}` | integrate/route/index.js |
| GET | `/integration/endpoints/` | integrate/route/index.js |
| GET | `/integration/{}/endpoint/{}` | integrate/lib/integrator.js |
| DELETE | `/integrator/{}` | integrate/route/third-party/integrator.js |
| GET | `/integrator/{}` | integrate/lib/integrator.js, integrate/route/third-party/integrator.js |
| PUT | `/integrator/{}` | integrate/lib/integrator.js, integrate/route/third-party/integrator.js |
| GET | `/integrators` | integrate/lib/restore3rd.js, integrate/route/index.js |
| DELETE | `/mio/{}` | integrate/route/third-party/mio.js |
| GET | `/mio/{}` | integrate/route/third-party/mio.js |
| PUT | `/mio/{}` | integrate/route/third-party/mio.js |
| GET | `/mios` | integrate/route/index.js |
| DELETE | `/nexmo/{}` | integrate/route/third-party/nexmo.js |
| GET | `/nexmo/{}` | integrate/route/third-party/nexmo.js |
| PUT | `/nexmo/{}` | integrate/route/third-party/nexmo.js |
| GET | `/nexmos` | integrate/route/index.js |
| DELETE | `/nhanh/{}` | integrate/route/third-party/nhanh.js |
| GET | `/nhanh/{}` | integrate/route/third-party/nhanh.js |
| PUT | `/nhanh/{}` | integrate/route/third-party/nhanh.js |
| GET | `/nhanhs` | integrate/route/index.js |
| DELETE | `/sapo/{}` | integrate/route/third-party/sapo.js |
| GET | `/sapo/{}` | integrate/route/third-party/sapo.js |
| PUT | `/sapo/{}` | integrate/route/third-party/sapo.js |
| GET | `/sapos` | integrate/route/index.js |
| POST | `/signin` | integrate/route/authorize.js, mobile/route/session.js |
| GET | `/user/search` | integrate/route/api/nexmo.js |
| DELETE | `/vietguy/{}` | integrate/route/third-party/vietguy.js |
| GET | `/vietguy/{}` | integrate/route/third-party/vietguy.js |
| PUT | `/vietguy/{}` | integrate/route/third-party/vietguy.js |
| GET | `/vietguys` | integrate/route/index.js |
| GET | `GET` | integrate/lib/integrator.js |
| GET | `integrators/` | integrate/lib/integrator.js |
| POST | `{}/callcenter/{}/contact` | mobile/route/unauthenticated/nexmo.js |
| GET | `{}/callcenter/{}/contact/{}/activities` | mobile/route/unauthenticated/nexmo.js |
| POST | `{}/callcenter/{}/contact/{}/activity` | mobile/route/unauthenticated/nexmo.js |
| POST | `{}/callcenter/{}/phone` | mobile/route/unauthenticated/nexmo.js |
| POST | `{}/user/resetPassword` | mobile/route/unauthenticated/auth_keycloak.js |
| GET | `{}/user/search` | mobile/route/unauthenticated/nexmo.js |
| GET | `}` | integrate/lib/integrator.js, integrate/route/api/integrator.js |

Liệt kê lại: `grep -rn "access.request" mobile integrate --include=*.js`.

---

## 4. Cách lần ra collection (mỗi URL ở mục 3)

Trong từng repo, lần theo: **route → controller → model/collection → (gọi tiếp service khác?)**

```bash
cd ~/gcalls/m-access-service
grep -rn "router\.\(get\|post\|put\|patch\|delete\)\|app\.\(get\|post\|put\|use\)" --include=*.js | grep -i "<đoạn url>"
grep -rnE "mongoose\.model\(|model\(['\"]|\.collection\(['\"]|db\.collection|getCollection" --include=*.js | sort -u
grep -rnE "versionSchema|VERSION_SCHEMA" --include=*.js          # schema theo phiên bản (tham số versionSchema)
grep -rnE "b-filter|b-command|b-record|FILTER_|COMMAND_|RECORD_" --include=*.js   # access có gọi tiếp service khác?
```

Với b-filter / b-command / b-record: tìm chúng **đọc/ghi** collection nào, và có ghi vào collection mà f-callbox cần không
(vd. b-record ghi link ghi âm vào calllog?). Collection chỉ do các service đó dùng nội bộ → **bỏ**.

Xem schema + kích thước trực tiếp trên Mongo cũ (chỉ đọc, không in giá trị):

```bash
# schema toàn bộ (database → collection → trường, kiểu, % có mặt, index)
MONGO_SRV="$(sed -n 's/^MONGO_SRV_LEGACY=//p' 1config/env/production.env)" node scripts/mongo-schema.js > mongo-schema-legacy.md
# kích thước từng collection (MB) để tính ngân sách 512 MB
mongosh "$(sed -n 's/^MONGO_SRV_LEGACY=//p' 1config/env/production.env)" --quiet --eval '
  db.adminCommand({listDatabases:1}).databases.filter(d=>!["admin","local","config"].includes(d.name)).forEach(d=>{
    const x=db.getSiblingDB(d.name);
    x.getCollectionNames().forEach(c=>{ const s=x.getCollection(c).stats();
      print([d.name,c,s.count,(s.size/1048576).toFixed(1)+" MB",(s.totalIndexSize/1048576).toFixed(1)+" MB idx"].join("\t")) }) })'
```

---

## 5. Bảng quyết định (đã chốt 2026-12-08)

### 5.1 Đường đi dữ liệu

m-access-service (`route/v1/*`) **không tự giữ dữ liệu nghiệp vụ**. Trong DB `access-service` nó chỉ giữ `callcenter`,
`user`, `confirm`, `flowid`, `reminder`, … Mọi thứ khác nó chuyển tiếp: **đọc → b-filter-service** (5 DB), **ghi →
b-command-service** (`customer-service`, `user-service`, `third-party-service`). b-record-service chỉ sở hữu
`record-service.{domain,pbx}` và ghi `recordUrl` vào activity qua access, nên b-omnibox không cần DB này.

Collection theo tổng đài đặt tên `<loại>_<idCallcenter>` (giữ nguyên quy ước). **Chỉ chuyển các tổng đài có tích hợp:**
T = `idCallcenter` của document chưa xoá trong `third-party-service.{integrator,hubspot,nhanh,vietguy,sapo,mio,nexmo,fpt}`,
giao với `access-service.callcenter`. Kết quả: **26/67 tổng đài**; danh sách nằm ở `1config/mongo/tenants.json`.

### 5.2 Bảng collection

MB = data + index, đo trên backup 2026-12-08 (`var/lib/mongodb`), chỉ tính 26 tổng đài.

| b-omnibox → access URL | Service | database.collection | Loại | MB | Giữ? | Ghi chú |
|---|---|---|---|---|---|---|
| middleware `/callcenter/{cc}/*`, `/signin`, `/callcenters` | access | `access-service.callcenter` | 2 | 0.02 | ✅ | `_id ∈ T` |
| `/signin`, `/user/search`, `agent/{id}`, `agents/all` | access | `access-service.user` | 2 | 0.7 | ✅ | `idCallcenter ∈ T` |
| `POST /confirm` | access | `access-service.confirm` | 2 | 0.0 | ✅ | `idCallcenter ∈ T` |
| `POST /callcenter/{cc}/calllog` | access | `access-service.flowid` | 1 | 0.03 | ✅ | khoá chạy calllog |
| `POST …/activity` (có hạn nhắc) | access | `access-service.reminder` | 1 | 0.3 | ✅ | |
| `/integrator(s)`, `POST /callcenter/{cc}/integrator` | filter / command | `third-party-service.integrator` | 2 | 0.3 | ✅ | `idCallcenter ∈ T` (bỏ 5 doc mồ côi) |
| `/integration/endpoint*`, `/integration/{tpl}/endpoint/{name}` | filter / command | `third-party-service.endpoint`, `.template` | 2 | 0.2 | ✅ | endpoint dùng chung, giữ hết |
| `/hubspot(s)`, `/nhanh(s)`, `/vietguy(s)`, `/sapo(s)`, `/mio(s)`, `/nexmo(s)`, `/fpt(s)` | filter / command | `third-party-service.{hubspot,nhanh,vietguy,sapo,mio,nexmo,fpt}` | 2 | 0.3 | ✅ | |
| `agent/{id}`, `agents/all`, `PUT agent/status`, signin | filter / command | `user-service.agent_*`, `role_*`, `team_*` | 2 | 2.5 | ✅ | 26 + 26 + 10 coll |
| `sipaccount/{id}` (pubsub, signin) | filter | `user-service.sipAccount_*` | 2 | 1.0 | ✅ | |
| `PUT agent/status` (log trạng thái) | command | `user-service.agentLogs_*` | 1 | 2.9 / 77 | ✅ 30 ngày | toàn bộ 77 MB |
| `templates/all`, `template/{id}` | filter / command | `customer-service.template_*` | 2 | 0.8 | ✅ | |
| `contactfields/all` | filter | `customer-service.contactField_*`, `groupField_*` | 2 | 0.5 | ✅ | |
| `contactgroups(/search)`, quyền xem theo nhóm agent | filter | `customer-service.contactGroup_*`, `agentGroup_*` | 2 | 3.1 | ✅ | |
| `activity/{id}/tags` | command | `customer-service.activityTag_*` | 1 | 33 | ✅ | giữ hết |
| `contacts/search`, `contact/{id}` CRUD | filter / command | `customer-service.contact_*` | 1 | ≈191 / 504 | ✅ một phần | contact **có activity trong 365 ngày** |
| `contactgroup/{id}/contacts(/search)` | filter / command | `customer-service.contactAndGroup_*` | 1 | ≈55 / 130 | ✅ một phần | theo các contact đã chọn |
| `activities`, `phone/{p}/activities`, `calllog`, `contact/{id}/activit*` | filter / command | `customer-service.activity_*` | 1 | 8 462 | ❌ | 30 ngày đã ≈275 MB → để integrator GCALLS |
| — | — | `customer-service.callLog_*` | 1 | 0 | — | backup không có collection nào |
| không gọi | access | `access-service.{endpoint,key,button}` | – | 0.2 | ❌ | rate-limit API / click-to-call |
| không gọi | record | `record-service.{domain,pbx}` | – | 0.1 | ❌ | |

**Đã chuyển lên Atlas `gcalls`** (Mongo 8.0, giữ tên DB gốc) ngày 2026-12-08: 4 DB, **245 collection, 631 109 document,
≈182 MB data + 74 MB index = 255.7 MB / 512 MB** (`mongo-verify.js`: 245/245 khớp số document + index).
Index trên Atlas lớn hơn khoảng 1,8 lần so với khi đo local, nên dự trù ngân sách theo số đo trên Atlas.
Tái tạo: `bash scripts/mongo-migrate.sh` (dựng DB tạm bằng `scripts/mongo-stage.js`, đối chiếu bằng `scripts/mongo-verify.js`).
Đổi phạm vi bằng `CONTACT_DAYS` / `AGENTLOG_DAYS`.

Ngân sách Atlas Free: **512 MB = dữ liệu + index**, **tối đa 500 collection** (giới hạn cứng). Thêm tổng đài/collection
→ đo lại bằng `--stage-only` trước. Vượt → nâng M10 (có phí) hoặc thu hẹp cửa sổ thời gian.

---

## 6. Chuyển collection đã chọn sang Atlas

```bash
OLD="$(sed -n 's/^MONGO_SRV_LEGACY=//p' 1config/env/production.env)"
NEW="$(sed -n 's/^MONGO_SRV=//p'        1config/env/production.env)"
# từng collection (lặp cho mỗi dòng "Giữ ✅")
mongodump    --uri "$OLD" --db <db> --collection <collection> --gzip --archive=dump/<db>.<collection>.gz
mongorestore --uri "$NEW" --gzip --archive=dump/<db>.<collection>.gz --nsInclude '<db>.<collection>'
# kiểm tra
MONGO_SRV="$NEW" node scripts/mongo-schema.js > mongo-schema-atlas.md
```

- `dump/` chứa dữ liệu thật → không commit, xoá sau khi xong.
- Atlas gói Free: tối đa 10 GB vào / 10 GB ra mỗi 7 ngày, 100 thao tác/giây – import từng phần.

> Cách trên dùng từng collection một. Thực tế đã làm theo cách ở **§8**: lọc theo tổng đài, chạy bằng
> `scripts/mongo-migrate.sh`, nguồn là backup local thay cho `MONGO_SRV_LEGACY`, vì Mongo cũ cần whitelist IP.

---

## 7. Việc còn mở (liên quan Mongo)

- [x] Điền bảng mục 5, chốt danh sách collection, chuyển lên Atlas (2026-12-08, từ backup `var/lib/mongodb` qua mongod 5.0 local)
- [ ] Đổi mật khẩu user Atlas `gad` (đã lộ) · tạo user `b-omnibox` quyền hẹp (readWrite trên DB đã chọn) → cập nhật `MONGO_SRV` trong 1config
- [ ] IP Access List Atlas cho App Hosting (không có IP cố định): `0.0.0.0/0` hay M10 + private endpoint
- [ ] Viết lớp truy cập Mongo trong b-omnibox thay `access.request(...)` cho nhóm cấu hình (integrator, endpoint, token)
- [ ] Integrator `GCALLS` cho dữ liệu hoạt động (loại 1)
- [ ] Đồng bộ dữ liệu phát sinh sau mốc backup (2026-12-08 12:45 UTC) trước khi b-omnibox chuyển hẳn sang Atlas
  (chạy lại `mongo-migrate.sh` với backup mới, sau khi xoá các DB tương ứng trên Atlas)

---

## 8. Đã hoàn thành (2026-12-08)

Nguồn: backup thô `var/lib/mongodb/data` (WiredTiger 10.0.1 = MongoDB 5.0, 8.4 GB, 2405 file). Chạy `mongod` 5.0.31 trên
**bản copy** (`--bind_ip 127.0.0.1 --port 27099`), bản gốc không bị đụng tới. Đích: Atlas `gcalls` (Mongo 8.0, trước đó trống).

1. **Phân tích mã nguồn** (chỉ đọc):
   - m-access-service: ánh xạ từng `route/v1/*.js` sang service phía sau. Đọc đi b-filter, ghi đi b-command;
     một số route dùng thẳng `model/*` trong DB `access-service`.
   - b-filter-service: `config/mongodb.js` và `model/*Service.js` dùng 5 DB.
   - b-command-service: `app.js` ghi 3 DB, `model/*/` đặt tên `<loại>_<tenant>`.
   - b-record-service: chỉ có `record-service.{domain,pbx}`.
   - Mã Mongo trong b-omnibox hiện đều bị comment.
2. **Kiểm kê backup**: 67 tổng đài.
   - Nặng nhất là `customer-service.activity_*`: 69 collection, 13 triệu document, khoảng 10,6 GB data.
   - Tiếp theo là `contact_*` (539 MB), `activityTag_*` (254 MB) và `contactAndGroup_*` (84 MB).
   - Không có `callLog_*`.
3. **Chọn tổng đài**: 26 tổng đài có tích hợp (`1config/mongo/tenants.json`), theo cách ở §5.1.
4. **Chọn collection**: theo bảng §5.2.
   - Lấy hết: cấu hình, đăng nhập, agent, sip, role, team, template, field, group, tag.
   - Danh bạ: chỉ contact có activity trong 365 ngày, kèm liên kết nhóm của các contact đó.
   - `agentLogs`: 30 ngày gần nhất.
   - Bỏ `activity_*`.
5. **Chuyển dữ liệu**: dựng DB tạm `omx__*` trên local (`scripts/mongo-stage.js`, chép đủ index), rồi `mongodump`, rồi
   `mongorestore --nsFrom omx__<db>.* --nsTo <db>.*` lên Atlas. 631 109 document, 0 lỗi.
6. **Kiểm tra**: `scripts/mongo-verify.js` cho kết quả 245/245 collection khớp số document và index; Atlas dùng 255.7 MB / 512 MB.
   Đã chạy lại `mongo-stage.js` bản trong repo: manifest khớp với lần chuyển dữ liệu.
7. **1config**: thêm `1config/mongo/` (`tenants.json`, `manifest.json`, `inventory.tsv`, `README.md`) và sửa `1config/README.md`.
   Nén và mã hoá lại `1config.tar.gpg` (gpg symmetric AES256, giữ nguyên các file cũ và quyền của chúng).
8. **Dọn dẹp**: tắt mongod local, xoá dump và các bản 1config đã giải mã trên máy làm việc.

Đối chiếu lại Atlas bất cứ lúc nào (chỉ đọc):

```bash
MANIFEST_FILE=1config/mongo/manifest.json mongosh "$(sed -n 's/^MONGO_SRV=//p' 1config/env/production.env)" \
  --quiet --file scripts/mongo-verify.js
```
