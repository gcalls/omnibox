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
| `POST /callcenter/{cc}/calllog` (đã comment) | access | `access-service.flowid` | – | 0.03 | ❌ | không còn code đọc/ghi (chỉ trường `body.flowid` của activity còn dùng) – xoá khỏi Atlas 2026-12-09 |
| `POST …/activity` (có hạn nhắc) | access | `access-service.reminder` | 1 | 0.3 | ✅ | |
| `/integrator(s)`, `POST /callcenter/{cc}/integrator` | filter / command | `third-party-service.integrator` | 2 | 0.3 | ✅ | `idCallcenter ∈ T` (bỏ 5 doc mồ côi) |
| `/integration/endpoint*`, `/integration/{tpl}/endpoint/{name}` | filter / command | `third-party-service.endpoint`, `.template` | 2 | 0.2 | ✅ | dùng chung, giữ hết (206 + 38). `template` **không lọc theo T** (bản 12-08 lọc nhầm → rỗng, sửa 2026-12-09) |
| `/hubspot(s)`, `/nhanh(s)`, `/vietguy(s)`, `/sapo(s)`, `/mio(s)`, `/nexmo(s)`, `/fpt(s)` | filter / command | `third-party-service.{hubspot,nhanh,vietguy,sapo,mio,nexmo,fpt}` | 2 | 0.3 | ✅ | |
| `agent/{id}`, `agents/all`, `PUT agent/status`, signin | filter / command | `user-service.agent_*`, `role_*`, `team_*` | 2 | 2.5 | ✅ | 26 + 26 + 10 coll |
| `sipaccount/{id}` (pubsub, signin) | filter | `user-service.sipAccount_*` | 2 | 1.0 | ✅ | |
| `PUT agent/status` (log trạng thái) | command | `user-service.agentLogs_*` | 1 | 2.9 / 77 | ✅ 30 ngày | toàn bộ 77 MB |
| `templates/all`, `template/{id}` | filter / command | `customer-service.template_*` | 2 | 0.8 | ❌ | thuộc gcallsce (CRM) – xoá khỏi Atlas 2026-12-09, b-omnibox đọc qua API gcallsce |
| `contactfields/all` | filter | `customer-service.contactField_*`, `groupField_*` | 2 | 0.5 | ❌ | thuộc gcallsce (CRM) – xoá khỏi Atlas 2026-12-09, b-omnibox đọc qua API gcallsce |
| `contactgroups(/search)`, quyền xem theo nhóm agent | filter | `customer-service.contactGroup_*`, `agentGroup_*` | 2 | 3.1 | ❌ | thuộc gcallsce (CRM) – xoá khỏi Atlas 2026-12-09, b-omnibox đọc qua API gcallsce |
| `activity/{id}/tags` | command | `customer-service.activityTag_*` | 1 | 33 | ❌ | thuộc gcallsce (CRM) – xoá khỏi Atlas 2026-12-09, b-omnibox đọc qua API gcallsce |
| `contacts/search`, `contact/{id}` CRUD | filter / command | `customer-service.contact_*` | 1 | ≈191 / 504 | ❌ | thuộc gcallsce (CRM) – xoá khỏi Atlas 2026-12-09, b-omnibox đọc qua API gcallsce |
| `contactgroup/{id}/contacts(/search)` | filter / command | `customer-service.contactAndGroup_*` | 1 | ≈55 / 130 | ❌ | thuộc gcallsce (CRM) – xoá khỏi Atlas 2026-12-09, b-omnibox đọc qua API gcallsce |
| `activities`, `phone/{p}/activities`, `calllog`, `contact/{id}/activit*` | filter / command | `customer-service.activity_*` | 1 | 8 462 | ❌ | 30 ngày đã ≈275 MB → để integrator GCALLS |
| — | — | `customer-service.callLog_*` | 1 | 0 | — | backup không có collection nào |
| không gọi (cần cho refactor) | access | `access-service.{endpoint,key,button}` | 2 | 0.2 | ✅ 2026-12-09 | `key`: `domain ∈ T` (22/31), `button`: `idCallcenter ∈ T` (14/15), `endpoint`: hết (12) |
| không gọi (cần cho refactor) | record | `record-service.{domain,pbx}` | 2 | 0.1 | ✅ 2026-12-09 | danh mục hạ tầng dùng chung, lấy hết (134 + 9) |
| không gọi (cần cho refactor) | filter / command | `third-party-service.clickToCall` | 2 | 0.0 | ✅ 2026-12-09 | `idCallcenter ∈ T` (2) |

**Hiện trạng Atlas `gcalls`** (Mongo 8.0, giữ tên DB gốc) từ 2026-12-09: 4 DB `user-service`, `access-service`,
`third-party-service`, `record-service` – **134 collection, 14 081 document, 8.6 MB (data + index) / 512 MB**
(`mongo-verify.js`: 134/134 khớp số document + index). Lần chuyển 2026-12-08 (245 collection, có `customer-service`) xem §8, thay đổi xem §9.
Index trên Atlas lớn hơn khoảng 1,8 lần so với khi đo local, nên dự trù ngân sách theo số đo trên Atlas.
Tái tạo: `bash scripts/mongo-migrate.sh` (dựng DB tạm bằng `scripts/mongo-stage.js`, đối chiếu bằng `scripts/mongo-verify.js`).
Đổi cửa sổ `agentLogs` bằng `AGENTLOG_DAYS`.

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
- [x] Bổ sung collection thiếu, xoá `customer-service` + `access-service.flowid` khỏi Atlas (2026-12-09, §9)
- [ ] Refactor dữ liệu cho integrate.gcalls.co theo kế hoạch §10 (thay `access.request(...)` bằng adapter `mongodb`)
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

---

## 9. Chuẩn bị Atlas cho refactor integrate.gcalls.co (2026-12-09)

Phạm vi mới: chỉ 4 DB mà omnibox (telecom/tích hợp) cần: `user-service`, `access-service`, `third-party-service`,
`record-service`. `customer-service` thuộc gcallsce (CRM): b-omnibox đọc contact, template, activity qua API gcallsce,
không giữ bản sao.

Kiểm tra trước khi đổi: Atlas khớp đúng manifest 2026-12-08 (245/245 collection, không thừa, không thiếu, không lệch).

| Việc | Chi tiết |
|---|---|
| Bổ sung từ backup | `third-party-service.template` (38, bản trước lọc nhầm theo T nên rỗng), `third-party-service.clickToCall` (2), `access-service.key` (22), `access-service.button` (14), `access-service.endpoint` (12), `record-service.domain` (134), `record-service.pbx` (9) |
| Xoá khỏi Atlas | DB `customer-service` (116 collection, 617 233 document), `access-service.flowid` (26 – không còn code dùng). Dữ liệu gốc vẫn còn trong backup `var/` |
| Kết quả | 4 DB · **134 collection · 14 081 document · 8.6 MB / 512 MB** · `mongo-verify.js` 134/134 khớp |
| Repo | `scripts/mongo-stage.js` theo phạm vi mới; `scripts/mongo-migrate.sh` dùng `DBS=(access-service third-party-service user-service record-service)`; `1config/mongo/manifest.json` = 134 collection |

Không chuyển (không code nào dùng): `access-service.{flowid,sip_tracking,_probe*,_distributed_job_leases}`,
`customer-service.{_probe_cmd,health_*}`, `record-service._distributed_job_leases`, `user-service.{domain,pbx}` (bản cũ).
`access-service._distributed_job_leases` vẫn được m-access dùng làm khoá cron trên Mongo cũ, không liên quan Atlas.

Còn thiếu: **dữ liệu phát sinh sau 2026-12-08 12:45 UTC** – cần backup mới hoặc whitelist IP vào Mongo cũ trước khi so I/O
với mobile.gcalls.co (§10.5).

---

## 10. Kế hoạch refactor dữ liệu cho integrate.gcalls.co

Mã nguồn: thư mục **`integrate/`** trên nhánh `dev-1.1.0-backend` (Deno + Hono + TS, `npm:mongodb@6`, Cloud Run
`integrate`, luồng `dev-*` → `dev` → `test` → `main` = integrate.gcalls.co; xem `integrate/README.md`).
Nguồn: 4 DB cũ trên Atlas (§9). Đích: cấu trúc mới dưới đây, cùng cluster.

### 10.1 Database và collection

| Loại | Tên | Nội dung |
|---|---|---|
| DB loại 1 – mỗi tổng đài 1 DB | `<idTenant>_<tenantName>` (tenantName ASCII, rút gọn; **cố định từ lúc tạo**, đổi tên tổng đài không đổi tên DB) | |
| └ collection loại 1 – giao dịch | `<idTenant>_<timeNumber>` | dữ liệu lịch sử, chỉ ghi thêm (`agentLog`, `confirm`, `reminder`); tối ưu tìm kiếm/thống kê theo thời gian |
| └ collection loại 2 – cấu hình | `<idTenant>_config` (duy nhất) | mọi thực thể cấu hình của tổng đài, phân biệt bằng `_m.kind`: `callcenter`, `user`, `agent`, `role`, `team`, `sipAccount`, `integrator`, `provider`, `clickToCall`, `button`, `key` – ít đổi, **cache** |
| DB loại 2 – duy nhất | `omniboxdb` | dùng chung: `tenants` (idTenant → dbName, sipDomain, apiKey băm), `directory` (email/username → idTenant, idUser – cần khi đăng nhập), `templates`, `endpoints`, `apiEndpoints`, `domains`, `pbxs`, `catalog` (danh sách collection giao dịch: khoảng thời gian, số document, MB, đã đóng), `locks`, `migrations` |

`timeNumber` = số giây kể từ mốc `2026-01-01 00:00:00`, 9 chữ số (đủ tới 2057): `02/01/2026 00:00:00` → `000086400`.
Collection giao dịch mới được tạo khi collection đang ghi vượt ngưỡng (đề xuất 200 000 document hoặc 32 MB, cấu hình được);
`catalog` cho biết khoảng thời gian của từng collection để chỉ mở đúng collection khi tìm/thống kê.

Giới hạn Atlas M0: **100 database, 500 collection** – 26 tổng đài ≈ 27 DB; quá giới hạn phải nâng M10.

### 10.2 Cấu trúc document – 3 phần

```jsonc
{
  "_id": "…",                                // giữ _id cũ khi chuyển dữ liệu
  "_m": {                                    // Phần 1 – meta chung, mọi DB/collection
    "kind": "sipAccount", "tenant": "<idTenant>|*", "key": "<khoá tự nhiên, unique theo kind>",
    "env": "dev|test|production",            // môi trường tạo/dùng document
    "origin": { "by": "migration|api|job|seed", "service": "integrate", "commit": "<sha>" },
    "isArchived": false,                     // thay xoá cứng; mặc định lọc bỏ khi phân trang
    "rev": 1, "createdAt": 0, "updatedAt": 0, "ver": ["v1"]
  },
  "v1": {                                    // Phần 2 – dữ liệu theo phiên bản (2–3 phiên bản cùng lúc theo API)
    "legacy": { "db": "user-service", "collection": "sipAccount_<idTenant>", "_id": "…" },
    "…": "trường cũ giữ nguyên tên/kiểu → trả đúng I/O cũ"
  },
  "_h": [                                    // Phần 3 – lịch sử thay đổi, giữ 50 mục gần nhất; mục đầu luôn là lúc tạo
    { "at": 0, "op": "create", "api": "migration:user-service.sipAccount", "ip": "…", "by": "system" }
  ]
}
```

Ghi: collection giao dịch **chỉ insert**; collection cấu hình và `omniboxdb` **upsert theo `(_m.kind, _m.key)`**
(`$set vN.*` + `$inc _m.rev` + `$push _h` có `$slice`), xoá = `isArchived:true` → không sinh dị bản.
Bí mật (mật khẩu SIP, `hapikey`, `pwd` vietguy, token trong `integrator.fields`, `apiKey`/`secret_api` của domain) mã hoá khi lưu.

### 10.3 Route

```
GET  /:idTenant/:idUser/:apiKey/:adapterName/:functionName?…   (đọc)      adapterName hiện tại: mongodb
POST /:idTenant/:idUser/:apiKey/:adapterName/:functionName     (ghi, JSON)  response: { success, result | error }
```

Kiểm tra: `apiKey` khớp `omniboxdb.tenants[idTenant]` (băm) → `idUser` có trong `<idTenant>_config` và còn hoạt động →
function được phép theo role. CORS cho `callbox.gcalls.co`, `call.gcalls.co`. Log và `_h[].api` luôn che `apiKey` thành `***`
(key trong URL dễ lộ qua log Cloud Run, lịch sử trình duyệt, Referer → nên nhận thêm header `X-Api-Key`).

### 10.4 Thứ tự làm

Mỗi collection cũ: (a) trình schema cũ → ánh xạ mới, danh sách function, cảnh báo cache/index/báo service khác →
(b) **người dùng duyệt** → (c) viết function + chuyển dữ liệu + test, push `dev-1.1.0-backend` → (d) so I/O (§10.5) rồi mới
sang collection tiếp theo.

**P0 – nền tảng** (`integrate/src`): `db/naming.ts`, `db/envelope.ts` (upsertByKey, archive, appendTx + tạo collection
mới + `catalog`), `router.ts` (route, xác thực, CORS, che key), `cache.ts`, `scripts/migrate.ts` (chạy lại vẫn ra cùng
kết quả, `--dry-run`), test với Mongo giả.

**P1 – user-service**

| Collection cũ (doc) | Đích | Function ↔ mobile.gcalls.co | Cảnh báo |
|---|---|---|---|
| `agent_<cc>` (1 881) | config `agent` | `agentGet`, `agentList` ↔ `GET /agents/all` | cache · index `v1.idSip`, `v1.idTeam` · báo `agentUpdated`/`cache-inv{user}` (m-web) |
| `role_<cc>` (333) | config `role` | `roleGet`, `roleList` ↔ `role` trong `/session` | cache · báo `cache-inv{meta}` |
| `team_<cc>` (27) | config `team` | `teamGet`, `teamList` | cache · ràng buộc `agent.idTeam`/`isLeader` |
| `sipAccount_<cc>` (802) | config `sipAccount`, key `extension@domain` | `sipAccountGet` ↔ `sip` trong `/session`, `sipAccountList`, `sipAccountUnassigned`, `sipAccountUpsert`, `sipAccountArchive` | mật khẩu đang lưu rõ → mã hoá · unique key · báo "SIP đổi" (m-web `web-user-<id>.sip` đang cũ tới 24 giờ) |
| `agentLogs_<cc>` (7 872) | giao dịch `agentLog` | `agentStatusSet` ↔ `PUT /agent/status`, `agentLogList` | chỉ insert (bỏ logic xoá/gộp cũ, gộp khi đọc) · index `{v1.idAgent, _m.createdAt}` · báo trạng thái realtime (Firestore) |

**P2 – access-service**

| Collection cũ (doc) | Đích | Function ↔ mobile.gcalls.co | Cảnh báo |
|---|---|---|---|
| `callcenter` (26) | config `callcenter` + `omniboxdb.tenants` + tạo DB tổng đài | `tenantGet` ↔ `callcenter` trong `/session` (không trả `apikey`) | cache mạnh · báo `cache-inv{cc}` |
| `user` (1 739) | config `user` + `omniboxdb.directory` | `userGet`, `userFind` ↔ trường user trong `/session` | unique email/username trong `directory` · báo `cache-inv{user}` |
| `confirm` (9) | giao dịch `confirm` | `confirmCreate` ↔ `POST /confirm` | ngắn hạn → `isArchived` sau khi dùng |
| `reminder` (835) | giao dịch `reminder` | `reminderList`, `reminderCreate` | thuộc CRM – cần chốt có giữ ở omnibox không |
| `key` (22) | config `key` (+ băm vào `tenants` nếu dùng làm apiKey) | `keyList` | bí mật · báo m-api (`key:<id>`) |
| `button` (14) | config `button` | `buttonGet` | báo `callButtonInfo` |
| `endpoint` (12) | `omniboxdb.apiEndpoints` | `apiEndpointList` | giới hạn tốc độ m-api · cache |

**P3 – third-party-service**

| Collection cũ (doc) | Đích | Function ↔ mobile.gcalls.co | Cảnh báo |
|---|---|---|---|
| `integrator` (105) | config `integrator` | `integratorList` ↔ `integrator` trong `/session` (bỏ `fields`, gom theo `host`/`templateName`), `integratorGet`, `integratorUpsert`, `integratorArchive` | `fields` chứa token → mã hoá · báo `integratorChanged/Deleted` + `epoch:meta` |
| `template` (38) | `omniboxdb.templates` | `templateGet` (theo tên) | cache · unique `name` · archive kéo theo endpoint + integrator |
| `endpoint` (206) | `omniboxdb.endpoints`, key `idTemplate:name` | `endpointGet`, `endpointByTemplate` ↔ phần tra cấu hình của `/integration/:tpl/endpoint/:name` | cache · unique key · giữ transpose/untranspose `parameters` · gọi CRM ngoài không thuộc adapter `mongodb` |
| `hubspot`, `nhanh`, `vietguy`, `sapo`, `mio`, `nexmo`, `fpt` (15) | config `provider` (v1 giữ dạng cũ) | `providerList` ↔ `hubspot{portalId}`, `nhanh{storeId}`, `sapo{tenant}`, `fpt{brands}`, `vietguy`, … trong `/session` | bí mật → mã hoá · báo `*Updated/*Deleted` · v2 có thể theo dạng `integrator` |
| `clickToCall` (2) | config `clickToCall` | `clickToCallGet` | báo `callButtonInfo` |

**P4 – record-service**

| Collection cũ (doc) | Đích | Function | Cảnh báo |
|---|---|---|---|
| `domain` (134) | `omniboxdb.domains`, key `name` | `domainGet`, `domainList` | cache · unique `name` · bí mật `apiKey/secret_api` · không có endpoint mobile → so với Mongo cũ / record.gcalls.co |
| `pbx` (9) | `omniboxdb.pbxs` | `pbxGet`, `pbxList` | b-record-service còn ghi DB cũ → chốt một nguồn ghi |

**P5 – tổng hợp và chuyển hẳn**: `sessionCompose` ↔ `GET /session` (gộp callcenter, user, agent, role, sip, integrator,
provider) · đồng bộ dữ liệu sau 2026-12-08 · xoá 4 DB cũ khi đã chuyển hẳn (cần xác nhận).

### 10.5 Kiểm thử I/O

Đăng nhập **callbox.gcalls.co** → DevTools Console → dán `integrate/scripts/console-compare.js` (sẽ viết ở P0):

```js
await cmp('/agents/all', 'agentList', {}, { ignore: ['_m', '_h'], sortBy: '_id' })
// gọi https://mobile.gcalls.co/agents/all (cookie phiên) và
// https://integrate.gcalls.co/<idTenant>/<idUser>/<apiKey>/mongodb/agentList → so sâu → ✔ PASSED hoặc danh sách khác
```

`apiKey` hỏi một lần, giữ trong `sessionStorage`, không in ra. Atlas là bản chụp 2026-12-08 nên phải đồng bộ lại (hoặc chỉ
so bản ghi không đổi) để tránh lệch giả; đăng nhập lại trước khi so `/session` vì mobile trả từ cache phiên.

### 10.6 Cần chốt trước P0

1. Múi giờ mốc `timeNumber` (đề xuất +07:00); dữ liệu trước 2026 dồn vào collection `000000000`.
2. Nguồn `apiKey`: tạo key mới cho từng tổng đài, chỉ lưu băm (đề xuất), hay dùng `callcenter.apikey` / `access-service.key`.
3. Ngưỡng tạo collection giao dịch (đề xuất 200 000 document / 32 MB) và số mục `_h` giữ lại (đề xuất 50).
4. Phần ghi agent/role/team/user/callcenter: integrate chỉ đọc (gcallsce là nguồn chuẩn, đồng bộ qua webhook – đề xuất) hay được ghi.
5. 7 collection provider: chỉ v1 dạng cũ, hay thêm v2 theo dạng `integrator`.
6. Giữ `reminder` ở omnibox hay trả về gcallsce.
