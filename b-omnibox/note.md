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
- [ ] call.gcalls.co đọc/ghi Firestore + RTDB trực tiếp, integrate chỉ xác thực lần đầu + admin + job đợt (§12)
- [ ] Đăng nhập plug-and-play (§12.4): email link trước; Keycloak OIDC từng realm bật sau qua `v1.auth.oidc` (Identity Platform)
- [ ] 3 câu hỏi để lại (§13)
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

## 8b. C0 – hạ tầng đã cấu hình (2026-12-10)

| Thành phần | Trạng thái |
|---|---|
| Firestore | dùng lại `(default)` (asia-southeast1, có hạn mức miễn phí; đã có call log của f-callbox) |
| RTDB | `omnibox-515602-default-rtdb.asia-southeast1.firebasedatabase.app`, locked mode (Rules thật ở P0) |
| Firebase Auth | Email/Password + **Email link** bật; `call.gcalls.co` trong Authorized domains; multi-tenancy vẫn bật (hỏi lại khi làm tới) |
| Service account | **chỉ còn `play-publisher`** (CI qua WIF + runtime Cloud Run); thêm Firebase Authentication Admin, Cloud Datastore User, Firebase Realtime Database Admin; đã xoá `firebase-adminsdk-fbsvc` |
| `integrate/1config` env | thêm `FIREBASE_PROJECT`, `FIRESTORE_DB=(default)`, `RTDB_URL`, `MONGO_DB=omnibox`, `ENCRYPTION_KEY` (AES-256-GCM) |
| Redis Cloud | không tạo (§11–§12: omnibox không dùng Redis). **2026-12-11:** `integrate/1config` có thêm `REDIS_HOST`, `REDIS_PASSWORD`, `REDIS_SUBSCRIPTION_HOST` của **Redis cũ** (local ← bản local cũ, dev/test/production ← bản production cũ) để phát lại sự kiện cũ khi cutover (§10.15) |
| Firebase App Hosting | **bỏ hẳn** (2026-12-10): `b-omnibox.yml` không còn job deploy; tắt API App Hosting, Developer Connect, Secret Manager; gỡ role Firebase App Hosting Admin của play-publisher. Backend chỉ chạy Cloud Run `integrate` |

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
Nguồn: 4 DB cũ trên Atlas (§9). Đích: database `omnibox` (§10.1), cùng cluster.
**Cập nhật §12:** không dùng máy chủ gcallsce, không còn Redis phía omnibox; call.gcalls.co làm việc trực tiếp với
Firestore/RTDB, integrate chỉ xác thực lần đầu, admin, thay đổi hàng loạt và job đợt.

### 10.1 Không gian tên – Mongo database `omnibox`, Firestore `(default)`, RTDB gốc `omnibox/`

**idTenant giữ nguyên giá trị cũ (chốt 2026-12-10, cách A):** 10/26 idCallcenter có `_` hoặc `@` (vd. `t0_tzZm7F`,
`r1Tlh85p@`) → tách tổng đài khỏi tên collection theo **hậu tố cuối** (`config` | 9 chữ số | `secrets` | `inbox` | `calls` |
`agentLogs`), không theo `_` đầu tiên; Rules dùng `coll.replace('_(config|…)$', '')`. Ký tự cho phép: chữ, số, `@`, `_`, `-`.

**Đã chốt 2026-12-09:** mọi collection mới nằm trong **một database duy nhất `omnibox`** (không chia database theo tổng
đài). idTenant nằm ở **tên collection** (tiền tố `<idTenant>_`) **và** trong **trường** `_m.tenant` của mọi document.
Dữ liệu tái sử dụng giữa các tổng đài (template) nằm ở `global_config` (idTenant = `global`); mọi dữ liệu có chủ nằm trong
`<idTenant>_config` / `<idTenant>_<timeNumber>` của tổng đài đó.

**Mongo Atlas – database `omnibox`: 2 kiểu collection theo tổng đài; `global` cũng là một "tổng đài"**

| Loại collection | Tên | Nội dung |
|---|---|---|
| giao dịch (theo tổng đài, nhiều collection) | `<idTenant>_<timeNumber>` | dữ liệu lịch sử, chỉ ghi thêm (`agentLog`, `call`, `confirm`, `reminder`); tối ưu tìm kiếm/thống kê theo thời gian |
| cấu hình (theo tổng đài, duy nhất) | `<idTenant>_config` | mọi thực thể của tổng đài, phân biệt bằng `_m.kind` (bảng dưới) – ít đổi, **cache** |
| cấu hình dùng chung (duy nhất) | `global_config` (= `<idTenant>_config` với idTenant = `global`) | chỉ dữ liệu **tái sử dụng giữa các tổng đài**: `kind: template` (+ `kind: migration` của chính nó) |

| `_m.kind` trong `<idTenant>_config` | Nguồn cũ | `_m.key` | Ghi chú |
|---|---|---|---|
| `callcenter` | `access-service.callcenter` | idTenant | tên, `realm` Keycloak (26/26 tổng đài có, không trùng), `isActive`, apiKey (băm), cấu hình mail (bí mật mã hoá) |
| `user` | `access-service.user` | idUser | email, realm… Một email **được** dùng ở nhiều tổng đài (idUser và tổng đài khác nhau); **trong một tổng đài email là duy nhất** với user chưa archive (dữ liệu cũ: 98 email trùng trong cùng tổng đài, đều do user `deleted` → chuyển thành `isArchived: true`; index unique một phần `(_m.kind, v1.email)` với `_m.isArchived: false`) |
| `agent`, `role`, `team` | `user-service.{agent_,role_,team_}<cc>` | `_id` cũ | |
| `integrator` | `third-party-service.integrator`, `hubspot`, `nhanh`, `vietguy`, `sapo`, `mio`, `nexmo`, `fpt`, `user-service.sipAccount_<cc>` | xem §10.1a | bí mật trong `v1.fields` mã hoá |
| `clickToCall`, `button` | `third-party-service.clickToCall`, `access-service.button` | `_id` cũ | |
| `key` | `access-service.key` (22 doc, 10 tổng đài: `domain` = idTenant) | `_id` cũ | API key m-api của một user (`idUser`, `email`, `role` – cả 22 đều `role 2`); 9 key của user đã `deleted` → `isArchived` |
| `apiEndpoint` | `access-service.endpoint` (12 doc, **không có idTenant**) | tên thao tác (`readManyContacts`, …) | xem ghi chú `apiEndpoint` bên dưới |
| `txCollection` | mới | tên collection giao dịch | mục lục collection giao dịch của tổng đài: `from`, `to`, `count`, `bytes`, `sealed` |
| `migration` | mới | `<nguồn>@<thời điểm>` | nhật ký chuyển dữ liệu / nâng phiên bản schema của tổng đài (số đọc/ghi/bỏ qua, checksum, commit) |

`timeNumber` = số giây kể từ mốc `2026-01-01 00:00:00`, 9 chữ số (đủ tới 2057): `02/01/2026 00:00:00` → `000086400`.
Collection giao dịch mới được tạo khi collection đang ghi vượt ngưỡng (đề xuất 200 000 document hoặc 32 MB, cấu hình được);
document `txCollection` cho biết khoảng thời gian của từng collection để chỉ mở đúng collection khi tìm/thống kê.

- Mọi index bắt đầu bằng `_m.tenant`, rồi `_m.kind`, `_m.key` (unique `(_m.kind, _m.key)` trong mỗi collection cấu hình).
- Xoá một tổng đài = drop `<idTenant>_*`. Không còn dữ liệu của tổng đài nằm ở collection dùng chung.
- Giới hạn Atlas M0: **500 collection cho cả cluster** – 26 tổng đài × (1 cấu hình + ≥ 1 giao dịch) + 1 ≈ 53; quá giới hạn
  phải nâng M10. Phân quyền Atlas là theo database: chỉ integrate truy cập `omnibox`.
- **`apiEndpoint` – truy ngược (2026-12-10):** `access-service.endpoint` là ACL của API công khai m-api (`m-api-service/lib/validator.js`
  `authorizeKey`), **không phải giới hạn tốc độ**: `whitelist` (`"*"` hoặc mảng email), `blacklist` (mảng email), `softLimit`
  = role tối thiểu của key, `hardLimit` = mức sàn admin không được hạ `softLimit` xuống dưới. Cả 12 doc đều
  `whitelist: "*"`, `blacklist: []`, `softLimit 2`, `hardLimit 1` → **không có user ID nào để truy ngược**; quyền đi theo
  chủ key: `key.domain` → idTenant, `key.idUser` → user (22/22 khớp user, 20/22 khớp email trong đúng tổng đài).
  Cách khai báo lại: chỉ chép 12 doc vào `<idTenant>_config` của **10 tổng đài có key**; ACL đổi từ email sang **idUser**
  (`v1.allow: "*" | [idUser]`, `v1.deny: [idUser]`, `v1.minRole`, `v1.floorRole`) vì một email có thể ở nhiều tổng đài;
  `v1.legacy` giữ `whitelist/blacklist/softLimit/hardLimit` gốc. Tổng đài tạo key đầu tiên → integrate chép bộ mặc định
  (hằng số trong mã, upsert theo `(_m.kind, _m.key)` nên chạy lại không trùng). Không mở lại API công khai thì bỏ cả `key` lẫn `apiEndpoint`.
- **Đăng nhập không cần bảng tra chung**, Keycloak tuỳ chọn (plug-and-play, §12.4): tổng đài lấy từ URL đăng nhập
  (`?tenant=<tên>`), integrate tra `tên → idTenant` (và `issuer → idTenant` khi có OIDC) trên bảng dựng trong RAM từ
  `kind: callcenter` của các `<idTenant>_config` lúc khởi động (26 doc); rồi tìm `kind: user` theo email trong `<idTenant>_config`.
- **Không có khoá job** (`_distributed_job_leases` / `global_locks`): job đợt Firestore → Mongo viết idempotent (`_id` cố
  định = `callId`, id log), chạy trùng cũng không ghi trùng.
- **Hoãn – hỏi lại người dùng khi làm tới tính năng ghi âm:** `record-service.domain`, `record-service.pbx`.

**10.1a – bộ tích hợp (`integrator`) và mẫu (`template`)** – SIP, SMS (vietguy, fpt, nexmo, …), CRM (HubSpot, Salesforce,
Nhanh, …) đều khai báo theo cùng một bộ:

- `kind: template` (trong `global_config`): bộ API (`v1.endpoints.<name>`) **dùng lại được** giữa các tổng đài, không có
  bí mật. Ví dụ HubSpot: endpoint giống nhau cho mọi khách.
- `kind: integrator` (trong `<idTenant>_config`): **mỗi bộ tích hợp khác nhau ở phần bí mật** (`v1.fields`, mã hoá), và
  - `v1.templateName` (tuỳ chọn): dùng lại bộ API của template;
  - `v1.endpoints.<name>` (tuỳ chọn): API **viết thẳng trong integrator** khi không dùng lại được, ví dụ Salesforce đã bị
    tuỳ biến theo từng dự án; endpoint trùng tên thì bản trong integrator **ghi đè** bản của template.
  - Tra endpoint: `integrator.v1.endpoints[name] ?? template(templateName).v1.endpoints[name]`.
- SIP: mỗi tài khoản 1 integrator `templateName: sip`, key `sip:<extension>@<domain>`, gán cho agent qua `agent.idSip`.
  Khớp với cách f-callbox đọc `gUserData.integrator[...]`.
- Dữ liệu hiện có (Atlas, 2026-12-09):
  - 38 template; 14 template được nhiều tổng đài dùng (vietguy 7, hubspot 6, zoho 6, salesforce 5, freshdesk 4, …),
    20 template chỉ 1 tổng đài dùng, 4 không ai dùng.
  - 132/206 endpoint gắn với template qua `idTemplate`.
  - **74 endpoint kiểu cũ không có `idTemplate`**: có trường `integrator` (tên), nối với 23 integrator kiểu cũ (có
    `integrator`, `host`, `fields`, `token`, không có `idTemplate`: freshdesk, pancake, bitrix24, getfly, zendesk,
    pipedrive, zoho, dynamics, infobip, sogo, sms, zohodesk, freshsales). Cách chuyển (thành template theo tên
    `integrator` hay viết thẳng vào từng integrator) chốt khi làm P3.
  - Chưa có template: `sip`, `mio` (và `bitrix24`, `getfly`, `infobip`, `sms` của integrator kiểu cũ).

**Firestore – database `(default)`** (client: `getFirestore(app)`; database có tên riêng không có hạn mức miễn phí và Firestore không đổi tên được → dùng lại `(default)`, chốt 2026-12-10), cùng quy ước tên collection:

| Collection / doc | Nội dung |
|---|---|
| `<idTenant>_config/tenant` | cấu hình tổng đài gộp 1 doc (callcenter, integrator gồm SIP/SMS/CRM bỏ `fields`, template/endpoint cần dùng) |
| `<idTenant>_config/directory` | danh sách agent/role/team gộp 1 doc |
| `<idTenant>_config/user_<idUser>` | hồ sơ, role, quyền của user |
| `<idTenant>_secrets/<idUser>` | SIP (cả mật khẩu), credential tích hợp được giao cho client – chỉ chính user đọc |
| `<idTenant>_inbox/<eventId>` | sự kiện riêng (trường `user`), TTL |
| `<idTenant>_calls/<callId>`, `<idTenant>_agentLogs/<auto>` | giao dịch chờ job đợt đẩy sang Mongo, TTL sau khi đẩy |
| `global_config/template_<name>` | template dùng chung – user đã đăng nhập chỉ đọc |

Mọi doc có `_m.tenant`. Rules: `match /{coll}/{id}` với `coll == request.auth.token.tenant + "_config"` (… `_inbox`,
`_calls`, …) – không cần chia database. **RTDB** (một instance): `omnibox/<idTenant>/status/<idUser>`.

**Redis** (chỉ khi chạy lại gcallsce, §11) – một logical DB, mọi key/kênh có tiền tố `omnibox:` và idTenant trong
**hash tag** `{<idTenant>}` (cùng slot khi dùng Redis Cluster), payload luôn có `tenant`:
key `omnibox:{<idTenant>}:<kind>:<id>`, kênh tổng đài `omnibox:{<idTenant>}`, kênh user `omnibox:{<idTenant>}:<idUser>`,
kênh hệ thống `omnibox:sys:<topic>`.

### 10.2 Cấu trúc document – 3 phần

```jsonc
{
  "_id": "…",                                // giữ _id cũ khi chuyển dữ liệu
  "_m": {                                    // Phần 1 – meta chung, mọi DB/collection
    "kind": "integrator", "tenant": "<idTenant>|*", "key": "<khoá tự nhiên, unique theo kind>",
    "env": "dev|test|production",            // môi trường tạo/dùng document
    "origin": { "by": "migration|api|job|seed", "service": "integrate", "commit": "<sha>" },
    "isArchived": false,                     // thay xoá cứng; mặc định lọc bỏ khi phân trang
    "rev": 1, "createdAt": 0, "updatedAt": 0, "ver": ["v1"]
  },
  "v1": {                                    // Phần 2 – dữ liệu theo phiên bản (2–3 phiên bản cùng lúc theo API)
    "legacy": { "db": "user-service", "collection": "sipAccount_<idTenant>", "_id": "…" },
    "templateName": "sip",                 // SIP khai báo theo bộ integrator (§10.1a)
    "…": "trường cũ giữ nguyên tên/kiểu → trả đúng I/O cũ"
  },
  "_h": [                                    // Phần 3 – lịch sử thay đổi, giữ 50 mục gần nhất; mục đầu luôn là lúc tạo
    { "at": 0, "op": "create", "api": "migration:user-service.sipAccount", "ip": "…", "by": "system" }
  ]
}
```

Ghi: collection giao dịch **chỉ insert**; collection cấu hình (`<idTenant>_config`, `global_config`) **upsert theo `(_m.kind, _m.key)`**
(`$set vN.*` + `$inc _m.rev` + `$push _h` có `$slice`), xoá = `isArchived:true` → không sinh dị bản.
Bí mật (mật khẩu SIP, `hapikey`, `pwd` vietguy, token trong `integrator.fields`, `fields` của mọi integrator) mã hoá khi lưu.

### 10.3 Route

```
GET  /:idTenant/:idUser/:apiKey/:adapterName/:functionName?…   (đọc)      adapterName hiện tại: mongodb
POST /:idTenant/:idUser/:apiKey/:adapterName/:functionName     (ghi, JSON)  response: { success, result | error }
```

Kiểm tra: `apiKey` khớp `kind: callcenter` trong `<idTenant>_config` (băm) → `idUser` có trong `<idTenant>_config` và còn hoạt động →
function được phép theo role. CORS cho `callbox.gcalls.co`, `call.gcalls.co`. Log và `_h[].api` luôn che `apiKey` thành `***`
(key trong URL dễ lộ qua log Cloud Run, lịch sử trình duyệt, Referer → nên nhận thêm header `X-Api-Key`).

### 10.4 Thứ tự làm

Mỗi collection cũ: (a) trình schema cũ → ánh xạ mới, danh sách function, cảnh báo cache/index/báo service khác →
(b) **người dùng duyệt** → (c) viết function + chuyển dữ liệu + test, push `dev-1.1.0-backend` → (d) so I/O (§10.5) rồi mới
sang collection tiếp theo.

**P0 – nền tảng** (`integrate/src`): `db/naming.ts`, `db/envelope.ts` (upsertByKey, archive, appendTx + tạo collection
mới + `kind: txCollection`), `router.ts` (route, xác thực, CORS, che key), `auth.ts` (`/auth/:tenant/options`, `/auth/session` – §12.4), `cache.ts`, `scripts/migrate.ts` (chạy lại vẫn ra cùng
kết quả, `--dry-run`), test với Mongo giả.

**P0 – đã xong (2026-12-10):** toàn bộ mục trên + `jobs/flush.ts`, `rules/` (nháp, chưa publish), 11 test
(MemoryStore, Firebase giả). Ngưỡng giao dịch/`_h` lấy từ env `TX_MAX_DOCS`, `TX_MAX_BYTES`, `HISTORY_MAX`
(mặc định 200 000 / 32 MB / 50 – còn hỏi lại, §10.6 #3).

**P1 – user-service** (⚠ mô hình danh tính mới ở §10.13: `agent` gộp vào `user`)

- ✅ `agent_<cc>` (duyệt + chuyển 2026-12-10): `_id` giữ nguyên, `deleted` → `_m.isArchived`, mọi trường khác giữ trong `v1`
  + nguồn gốc ở `_m.origin.legacy`; function `agentGet`, `agentList` (dạng cũ, so I/O), `directoryRebuild` (bản chiếu `<t>_config/directory`);
  index `v1.idSip`, `v1.idTeam`. Dry-run: 1 881 doc / 26 tổng đài, 875 archive; 1 734 `_id` khớp `access-service.user`,
  **147 agent không có user** (vẫn chuyển, xem lại khi làm P2 `user`).
- ✅ `role_<cc>` (333 doc / 26 tổng đài), `team_<cc>` (27 doc / 10 tổng đài) – duyệt + chuyển 2026-12-10, cùng quy tắc agent;
  function `roleGet`, `roleList`, `teamGet`, `teamList`; bản chiếu `directory` gồm `agents`, `roles`, `teams`.
- ⏸ **Bảo lưu (2026-12-10):** `sipAccount_<cc>` (802 doc → `kind: integrator` templateName `sip`, key `sip:<ext>@<domain>`,
  mật khẩu mã hoá, `sipList/sipGet/sipUnassigned/secretsRebuild`) và `agentLogs_<cc>` (7 872 doc → giao dịch
  `kind: agentLog`, `agentLogList/agentStatusSet`) – **hỏi lại sau khi xong P3 third-party-service**.
- 🗑 Đã xoá 147 agent "mồ côi" (`_id` không có trong `access-service.user`) khỏi `omnibox` (2026-12-10); mapper `agent_`
  bỏ qua agent không có user. ② `_m.createdAt` của dữ liệu chuyển sang = `createdAt` gốc.
- 🔎 Trước mỗi bước tiếp theo: người dùng kiểm duyệt cấu trúc document đã chuyển (`inspect --db omnibox --suffix _config
  --kind <kind> --example`).

| Collection cũ (doc) | Đích | Function ↔ mobile.gcalls.co | Cảnh báo |
|---|---|---|---|
| `agent_<cc>` (1 881) | config `agent` | `agentGet`, `agentList` ↔ `GET /agents/all` | cache · index `v1.idSip`, `v1.idTeam` · báo `agentUpdated`/`cache-inv{user}` (m-web) |
| `role_<cc>` (333) | config `role` | `roleGet`, `roleList` ↔ `role` trong `/session` | cache · báo `cache-inv{meta}` |
| `team_<cc>` (27) | config `team` | `teamGet`, `teamList` | cache · ràng buộc `agent.idTeam`/`isLeader` |
| `sipAccount_<cc>` (802) | config `integrator`, `templateName: sip`, key `sip:<extension>@<domain>` (§10.1a) | function chung của integrator (`integratorGet/List/Upsert/Archive` lọc `templateName=sip`) + `sipUnassigned` ↔ `sip` trong `/session` | mật khẩu đang lưu rõ → mã hoá trong `fields` · unique key · ghi sẵn `<t>_secrets/<u>` (Firestore) khi đổi |
| `agentLogs_<cc>` (7 872) | giao dịch `agentLog` | `agentStatusSet` ↔ `PUT /agent/status`, `agentLogList` | chỉ insert (bỏ logic xoá/gộp cũ, gộp khi đọc) · index `{v1.idAgent, _m.createdAt}` · báo trạng thái realtime (Firestore) |

**P2 – access-service** (⚠ viết lại theo §10.13: `callcenter` → `global_config` `kind: tenant`, `user` + `agent` → `kind: user`)

| Collection cũ (doc) | Đích | Function ↔ mobile.gcalls.co | Cảnh báo |
|---|---|---|---|
| `callcenter` (26) | tạo `<id>_config` + `kind: callcenter`; `realm` cũ → `v1.auth.oidc` với `enabled: false` (§12.4) | `tenantGet` ↔ `callcenter` trong `/session` (không trả `apikey`), `tenantAuthSet` (admin bật/tắt Keycloak) | cache mạnh · bảng RAM `tên/issuer → idTenant` cho đăng nhập · bí mật mail mã hoá |
| `user` (1 739) | config `user` (807 user `deleted` → `isArchived`) | `userGet`, `userFind` ↔ trường user trong `/session` | email unique trong tổng đài với user chưa archive (index unique một phần); một email được dùng ở nhiều tổng đài |
| `confirm` (9) | giao dịch `confirm` | `confirmCreate` ↔ `POST /confirm` | ngắn hạn → `isArchived` sau khi dùng |
| `reminder` (835) | giao dịch `reminder` | `reminderList`, `reminderCreate` | thuộc CRM – cần chốt có giữ ở omnibox không |
| `key` (22) | config `key` của 10 tổng đài (`domain` → idTenant; 9 key của user `deleted` → `isArchived`) (+ băm vào `kind: callcenter` nếu dùng làm apiKey) | `keyList` | bí mật → chỉ lưu băm · index `v1.idUser` |
| `button` (14) | config `button` | `buttonGet` | báo `callButtonInfo` |
| `endpoint` (12) | `kind: apiEndpoint` chép vào `<idTenant>_config` của 10 tổng đài có `key`; ACL email → idUser (§10.1) | `apiEndpointList`, `apiEndpointAuthorize(idUser, op)` | cache · bỏ cùng `key` nếu không mở API công khai |

**P3 – third-party-service** – **hỏi người dùng từng bộ tích hợp** (từng template trong 38, từng integrator kiểu cũ, từng
nhóm 74 endpoint không `idTemplate`): đưa vào `global_config` `kind: template` để dùng lại, hay viết `endpoints` thẳng
trong `kind: integrator` của tổng đài (tuỳ biến riêng, vd. Salesforce). Trình kèm số tổng đài đang dùng và mức khác nhau
giữa các bản endpoint; chưa có câu trả lời thì chưa chuyển bộ đó.

| Collection cũ (doc) | Đích | Function ↔ mobile.gcalls.co | Cảnh báo |
|---|---|---|---|
| `integrator` (105) | config `integrator`: `templateName` (dùng lại template) và/hoặc `endpoints` viết thẳng (không dùng lại được, vd. Salesforce tuỳ biến) – §10.1a | `integratorList` ↔ `integrator` trong `/session` (bỏ `fields`, gom theo `host`/`templateName`), `integratorGet`, `integratorUpsert`, `integratorArchive` | `fields` chứa token → mã hoá · báo `integratorChanged/Deleted` + `epoch:meta` |
| `template` (38) + `endpoint` (206) | `global_config` `kind: template`, key `name`; 132 endpoint có `idTemplate` gộp vào `v1.endpoints.<name>`; 74 endpoint kiểu cũ (không `idTemplate`) hỏi người dùng từng nhóm khi làm P3 (§10.1a) | `templateGet` (theo tên, kèm endpoints), `endpointResolve` (integrator → template) ↔ phần tra cấu hình của `/integration/:tpl/endpoint/:name` | cache · unique `name` · giữ transpose/untranspose `parameters` · archive template kéo theo integrator · gọi CRM ngoài không thuộc adapter `mongodb` |
| `hubspot`, `nhanh`, `vietguy`, `sapo`, `mio`, `nexmo`, `fpt` (15) | config `integrator`, `templateName` = tên nhà cung cấp (§10.1a); tạo thêm `kind: template` tương ứng (dữ liệu cũ chưa có) | function chung của integrator ↔ `hubspot{portalId}`, `nhanh{storeId}`, `sapo{tenant}`, `fpt{brands}`, `vietguy`, … trong `/session` | bí mật → mã hoá trong `fields` |
| `clickToCall` (2) | config `clickToCall` | `clickToCallGet` | báo `callButtonInfo` |

**P4 – record-service: hoãn.** `domain` (134), `pbx` (9) vẫn ở DB cũ `record-service` trên Atlas; khi làm tới tính năng ghi âm
thì hỏi lại người dùng cách giải quyết (không tạo `global_domains`, `global_pbxs`).

**P5 – tổng hợp và chuyển hẳn**: `sessionCompose` ↔ `GET /session` (gộp callcenter, user, agent, role, integrator gồm
SIP/SMS/CRM) · đồng bộ dữ liệu sau 2026-12-08 · xoá 4 DB cũ khi đã chuyển hẳn (cần xác nhận).

### 10.5 Kiểm thử I/O

Đăng nhập **callbox.gcalls.co** → DevTools Console → dán `integrate/scripts/console-compare.js` (sẽ viết ở P0):

```js
await cmp('/agents/all', 'agentList', {}, { ignore: ['_m', '_h'], sortBy: '_id' })
// gọi https://mobile.gcalls.co/agents/all (cookie phiên) và
// https://integrate.gcalls.co/<idTenant>/<idUser>/<apiKey>/mongodb/agentList → so sâu → ✔ PASSED hoặc danh sách khác
```

`apiKey` hỏi một lần, giữ trong `sessionStorage`, không in ra. Atlas là bản chụp 2026-12-08 nên phải đồng bộ lại (hoặc chỉ
so bản ghi không đổi) để tránh lệch giả; đăng nhập lại trước khi so `/session` vì mobile trả từ cache phiên.

### 10.7 Semantic versioning cho database (duyệt 2026-12-10)

```
global_config  kind dbVersion  key "omnibox"   v1.version  – quy ước chung (tên collection, _m/_h, cách chia)
               kind schema     key "<kind>@<MAJOR>"  v1 { kind, version, jsonSchema, changelog[] }
document       _m.schema = "<semver lúc ghi>" · _m.ver = ["v1", …] (MAJOR đang có) · payload v<MAJOR>
```

| Bậc | Khi nào | Cách làm |
|---|---|---|
| MAJOR | đổi tên/xoá trường, đổi kiểu, đổi nghĩa | `v2` song song `v1`: mở rộng → chuyển → thu hẹp (bỏ `v1` khi mọi tổng đài đã lên `v2`) |
| MINOR | thêm tương thích ngược: trường tuỳ chọn, enum, index | ghi thẳng vào `v1`, code cũ bỏ qua trường lạ |
| PATCH | sửa dữ liệu, không đổi hình dạng | migration chạy lại được; nâng `_m.schema` khi ghi |
| `0.x.y` | kind chưa duyệt ánh xạ (callcenter, user, call, agentLog) | chưa ổn định |

Code: `integrate/src/schema/registry.ts` (version + jsonSchema + changelog, validate khi ghi – sai schema thì từ chối);
`src/schema/lock.json` + `schema_test.ts`: đổi jsonSchema mà không tăng version → CI đỏ. Đồng bộ lên `global_config`:
task `schema-sync`. Khởi điểm: dbVersion 1.0.0; agent/role/team/migration/txCollection 1.0.0.

### 10.8 Sharding (duyệt 2026-12-10)

| Tầng | Khi nào | Cách |
|---|---|---|
| L0 (hiện tại, M0) | – | chia sẵn ở mức collection: `<t>_config`, `<t>_<timeNumber>` |
| L1 | tổng đài lớn | `global_config` kind `placement` key `<t>` → `{ cluster, db, region, rtdb }`; integrate tra bảng rồi mở đúng cụm (tạo khi cần; mặc định `gcalls/omnibox`) |
| L2 | một collection quá lớn (M30+) | shard Mongo: `<t>_config` key `{_m.tenant, _m.kind, _m.key}` (đã unique) · `<t>_<timeNumber>` key `{_m.tenant, _m.bucket, _id}` |

Trường thêm ngay: **`_m.bucket`** = FNV-1a(`tenant|kind|key`) % 1024 – không đổi sau khi tạo (giao dịch dùng `_id` làm key).
`_m.tenant`, `_m.kind`, `_m.key` bắt buộc không đổi. Firestore tự chia; RTDB tách theo tổng đài qua `placement.rtdb`.

### 10.9 Cổng chất lượng khi chuyển hàng loạt (~8 GB) – không mang dữ liệu hỏng/tàn dư sang (chốt 2026-12-10)

Nguyên tắc: **kiểm tra mâu thuẫn giữa thiết kế và dữ liệu thật mỗi lần triển khai** – dry-run trước, đọc báo cáo, người
dùng duyệt rồi mới ghi. Mỗi doc đi qua các cổng sau; doc trượt cổng bị **loại (không ghi)**, báo cáo số lượng theo lý do;
danh sách id → artifact riêng 1 ngày (không in log):

| Cổng | Kiểm tra | Ví dụ đã gặp |
|---|---|---|
| 1. Schema | payload đúng jsonSchema của kind (kiểu, bắt buộc, không trường lạ) – `validate()` | – |
| 2. Tham chiếu | khoá ngoại tồn tại: agent→user (`access-service.user`), agent→role, `idSip`→sipAccount, `idTeam`→team | 147 agent không có user → bỏ qua (`prepare()` của mapper) |
| 3. Thời gian | `at`/`createdAt` là số hợp lệ (ms), không ở tương lai xa | kiểm khi làm `agentLogs` |
| 4. Trùng khoá | `(_m.kind, _m.key)` không trùng trong một tổng đài (vd. `sip:<ext>@<domain>`) | kiểm khi làm `sipAccount` |
| 5. Tổng đài | idTenant đúng định dạng, tổng đài còn tồn tại (`callcenter`) | – |
| 6. Đối soát | số đọc = ghi + noop + loại + bỏ qua; checksum dry-run = checksum ghi thật | đã có (`MigrateStats`) |

Payload luôn **thay toàn bộ** (`replace`) khi chuyển → trường bị bỏ ở nguồn/mapper không còn sót trong đích.
Nguồn gốc nằm ở `_m.origin.legacy` (`{db, collection, _id}`; doc mới = `null`) – `v1` giống nhau giữa các tổng đài.

### 10.10 Tối ưu truy vấn / index / cache / profiler (duyệt 2026-12-10)

| Mảng | Quy tắc |
|---|---|
| Truy vấn | trong `<t>_config` luôn lọc `_m.kind` + khoá/trường có index; projection; phân trang theo khoảng (không `skip`); giao dịch chỉ mở collection theo mục lục `txCollection` (from/to); client đọc bản chiếu Firestore |
| Index | ESR; partial theo `_m.kind`; giao dịch: `{_m.kind, v1.idAgent, _m.createdAt:-1}`, `{_m.kind, _m.createdAt:-1}` tạo khi mở collection; `$indexStats` định kỳ, ẩn rồi mới xoá |
| Cache | L1 RAM/instance (callcenter/apiKey/user 60 s, bảng tổng đài 5 phút, cả kết quả "không có" – cache âm), xoá khi ghi; L2 Redis chỉ khi cần nhất quán nhiều instance |
| Profiler | log thao tác chậm ≥ `MONGO_SLOW_MS` (100 ms) chỉ in **hình dạng** filter; task `explain` (exit 1 khi COLLSCAN hoặc docsExamined/nReturned > 10); header `Server-Timing`; lên M10 thì bật Query Profiler + Performance Advisor |

### 10.11 Vector / AI – **làm sau cùng** (chốt 2026-12-10)

Atlas Vector Search có trên M0 nhưng tối đa 3 index (search + vector) → một collection chung `ai_embeddings` (ngoại lệ
quy ước `<t>_…`), lọc bắt buộc theo `_m.tenant`; BinData float32 + binary quantization có rescoring; `_m.embedding =
{model, dim, version}` (đổi model/dim = MAJOR, đổi cách cắt đoạn = MINOR); mỗi chunk trỏ nguồn (`_m.origin` + `rev`),
job embed lại khi `rev` nguồn đổi; không để vector trong `<t>_config` / bản chiếu. Hybrid search: `$rankFusion`.

Thứ tự tính năng (khi tới giai đoạn AI): ⑥ gợi ý ánh xạ trường tích hợp → ⑤ gộp khách hàng trùng giữa CRM →
① tìm cuộc gọi theo ý nghĩa, ③ tóm tắt/gắn nhãn, ⑦ QA, ⑧ gom chủ đề (cần speech-to-text, P4, lên Flex/M10) →
② trợ lý agent, ④ định tuyến theo ý định, ⑨ AI agent thao tác thay người.

**Chuẩn bị sẵn trong lúc xây database mới (không làm AI bây giờ):**

| Chuẩn bị | Ở đâu |
|---|---|
| Giữ nguyên văn bản gốc (ghi chú, mô tả, tên/nhãn trường, `parameters` của endpoint) – không cắt, không gộp mất nghĩa | mọi mapper (P1–P3) |
| `_m.rev`, `_m.updatedAt`, `_m.origin` ổn định → dấu hiệu embed lại | đã có |
| Giữ tên `ai_embeddings`, kind `embedding` (không dùng cho việc khác) | quy ước tên |
| Template / endpoint (P3): giữ `name`, mô tả, tên tham số dạng chữ rõ ràng | P3 |
| Giao dịch cuộc gọi: chừa trường tuỳ chọn `v1.recordingRef`, `v1.transcriptRef`, `v1.lang` (MINOR khi thêm) | schema `call` (P4/P5) |

### 10.12 Hệ thống tích hợp – in-app marketplace (chốt 2026-12-10, P3)

Thứ tự làm: **khác (connector dữ liệu, iframe, hooks) → sms → call** (clickToCall nằm trong call).

```
Tenant ─┬─ integrator A ◀── user 1, user 2     (1 user kích hoạt đúng 1 integrator: agent.activeIntegrator)
        └─ integrator B ◀── user 3
             ├─ connectors[]  mỗi bên thứ ba: template (hoặc inline) + accounts[] (xác thực riêng)
             │    └─ accounts[]: {config, 🔒 credentials, users[]}  – 1 user ≤ 1 account / connector
             ├─ iframe.tabs[] {label, uses[connector], script}  – script chỉ gọi endpoint của connector trong `uses`
             ├─ hooks[] callStarted | callEnded | smsSent  ·  callerName
             └─ nút trên keypad suy từ connector: template.provides ∋ call → nút gọi, ∋ sms → nút SMS, ∋ ott → nút OTT
```

- **Không ghi loại tích hợp** (distributor/supplier, CRM/SMS) vào document: suy ra từ `provides` và endpoint `op`
  (`read | write | auth`). Template = mẫu **một bên thứ ba** (auth + endpoints + script tab mặc định), có semver và
  `market` (publisher, visibility public/unlisted/private + tenants, status draft/review/published/deprecated). Không bỏ
  template/nhà cung cấp nào (bravo, gapone, esms, nhanhv2, hubspot, nhanh, vietguy, sapo, mio, nexmo, fpt → template/connector).
- **Bỏ collection `endpoint`**: endpoint nằm trong template (connector tham chiếu `template@^x`, sửa riêng qua
  `overrides`) hoặc `spec.inline` (integrator không dùng lại được template: Salesforce tuỳ biến, bitrix24…).
- **Tham số xác thực** có `secret` và `exposure`: `client` (được xuống trình duyệt, vd. mật khẩu SIP) / `server`
  (chỉ dùng qua relay `integrate`). Endpoint `transport: relay | direct`.
- **customer-service** (lịch sử, tên danh bạ) = connector first-party `omnibox-contacts`, hiển thị trong tab iframe.
- **Bundle**: mỗi user 1 file `.js` – `/{idTenant}/{idUser}/bundle@{sha256}.js` (Firebase Storage bucket mặc định,
  rules theo `auth.tenant` + `auth.uid`), gồm script tab của integrator đang kích hoạt + mã tuỳ biến cũ (commit `ce995ec`
  `f-callbox/src/customCallbox`, `customCrmFunction`) + file tích hợp đang nằm ở static.gcalls.co / build cùng
  mobile.gcalls.co, callbox.gcalls.co, shell-extension, shell-mobile, m-integrate-service. Không build cùng call/integrate.
- **Giảm chi phí**: Firestore 1 doc nhỏ / user `{idTenant}_sync/{idUser}` = `{integrator, bundleSha, secretsRev}` (không
  secret, 1 listener); tải bundle khi `bundleSha` đổi; secret (`exposure: client`, chỉ account của user) lấy từ Mongo
  qua Cloud Run `/{idTenant}/{idUser}/{apiKey}/integrator/secrets` khi `secretsRev` đổi, lưu IndexedDB. Không dùng Redis.
- **Chuyển dữ liệu cũ**: mỗi tenant 1 integrator "mặc định" gộp mọi integrator cũ (mỗi integrator cũ → 1 connector),
  mọi agent kích hoạt integrator đó; `sipAccount_` → `accounts[]` của connector SIP (`users` từ `agent.idSip`);
  `info.dataFunction` → tab script, `logFunction/preLogFunction` → hooks, `setName` → `callerName`.

#### 10.12a Chốt bổ sung (2026-12-10, sau khi đọc mã cũ + dữ liệu thật) – thay các dòng mâu thuẫn ở trên

| Chủ đề | Chốt |
|---|---|
| SIP | **Không** lưu ở dữ liệu từ user-service: bỏ `agent.idSip` (agent 1.0.0 ghi đè), bỏ `agent.activeIntegrator`. Sau login integrate tìm integrator chứa user → account SIP |
| Integrator | Tenant có nhiều integrator, **1 user ↔ 1 integrator** (`integrator.members[]`, unique multikey `integrator_member`) |
| Connector | **Document riêng** `kind: connector` trong `<t>_config`; integrator tham chiếu `connectors: [id]`. Connector = **1 ngữ cảnh xác thực** (1 org / 1 bản cài), endpoint có thể nằm trên nhiều host (vd. zoho accounts + zohoapis + desk) |
| Chống trùng | Trong 1 tenant không có 2 connector giống hệt (host + định dạng endpoint + credential): `v1.fingerprint` = SHA256(host đã thay biến, tập định dạng, HMAC credential gốc), unique partial `connector_fingerprint`; ghi thẳng, `E11000` → 409 / gộp khi migrate (hợp `hosts[]`). Khoá `_m.key` = id ổn định |
| Account | Nhiều account trong 1 connector = cùng org, khác credential (định danh org: domain / portalId / tenant / host đã thay biến; không có định danh → connector riêng). 1 user ≤ 1 account / connector và ≤ 1 account / kênh (call · sms · ott). `accountPolicy`: `assign` (mặc định) · `roundRobin` · `failover` |
| `hosts[]` | Whitelist website để **quét HTML tìm số điện thoại → hiện nút gọi/SMS** (click-2-call/sms) trên trang đã khai báo; không dùng để chọn integrator hay tab. `host` cũ của integrator = domain trang nhúng callbox → đưa vào `hosts[]` |
| Template | Chỉ để **khai báo nhanh** connector + **sửa hàng loạt** khi hãng đổi API; connector luôn chép (`spec.inline`), `spec.from` = nhãn. Template = **cùng định dạng endpoint, không tính host**, chỉ cho brand dùng lại được. endpoint = host + format (`METHOD path?query`) |
| Không làm template | salesforce (luôn custom), gosu, icanread (sogo), api, dynamics, odoo (addon `/gcall/api` riêng), các template mang tên khách (cashbee688…) |
| Tên template | bỏ tiền tố `my` (freshworks, sapo, sapogo); giữ getflycrm, vietguys; pages → **pancake**; bitrix + bitrix24 + bitrixselfhost + thuanphong → **bitrix24** (self-hosted) |
| Trùng tên endpoint (trong template, do gộp nhiều nguồn) | Đối chiếu tài liệu hãng, giữ bản hãng còn hỗ trợ, sửa connector dùng bản kia. Pipedrive v1 (persons/deals/activities) hết hỗ trợ 2026-08-01 → v2; `/persons/find` đã gỡ; zoho desk 2 cặp khác chức năng → đổi tên |
| Endpoint | thêm `restMethod`, `aliases` (`<nguồn>:<tên cũ>`), `status` (`active` / `eol`), `replacement`, `doc`; endpoint cần chữ ký khai báo `sign` (nhanh md5, mio sha256) |
| Collection nhà cung cấp (thế hệ 1) | Đối chiếu bằng HMAC (`p3-providers`): trùng → bỏ; khác brandname/số gửi → `config.senders[]` của account; hapikey hubspot → bỏ (ngừng 2022-11-30), giữ `portalId` làm định danh org; mio → custom connector |
| Chốt từng bản ghi (2026-12-10 tối) | **Bỏ** sapo "Becksport" và nhanh (r1Tlh85p@) – `P3_EXCLUDED_PROVIDERS`; **không** có template odoo (odoo `5f591e` rTGkDjoLU = custom connector); **tạo** custom connector mio (WuKF23ogQ, engine ký sha256); giữ wdSXuKUYe |
| gcallsce | ⏸ hoãn (endpoint `api.gcalls.co` giữ trong connector, gắn `pending: "gcallsce"`) |
| Sức khoẻ (`p3-health`) | T1 tài liệu hãng · T2 DNS + HTTPS không credential (kiểm lại từ VN nếu timeout) · T4 dấu vết agent + lịch sử cuộc gọi (backup, chạy local). Không gọi endpoint bằng credential khách (T3 chưa duyệt) |
| Loại khi chuyển | 8 integrator cũ / 9 connector (`src/migrate/p3_exclude.ts`): thuanphong ×2, bitrix24, nhanh, salesforce ×2 (DNS không còn), odoo `eb64d6`, icanread, iris (timeout cả từ VN). Không bỏ tenant nào (25/26 có cuộc gọi 12 tháng; wdSXuKUYe ngừng từ 2025-07 – **giữ**) |
| Đã ghi Mongo | `global_config`: template `bitrix24@1.0.0` (16 REST method, dựng tay `src/migrate/templates/`), schema `template@0`, `integrator@0` |
| ⚠ Việc mở trước P5 | Backup có **69** tổng đài có cuộc gọi, mới chuyển 26 (có tích hợp). ~43 tổng đài còn hoạt động (vd. IdLblN-9n, cqHAFmjCc, dTTpR9iaC…) chưa có agent/role/team trên omnibox |

#### 10.12b Định nghĩa lại (chốt 2026-12-11) – thay phần mâu thuẫn ở 10.12 / 10.12a

| Khái niệm | Chốt |
|---|---|
| **Connector** | Proxy **phía server Omnibox tới đúng 1 host**; mọi endpoint (có/không xác thực) và mọi **link** (url mở tab) phải khai báo ở connector. Trình duyệt / custom JS **không** dùng url trực tiếp |
| **authProfiles** | Connector khai báo nhiều hồ sơ xác thực, **mỗi endpoint chọn 1** (`auth: <id>`, mặc định `none`): `none` · `basic` (danh sách user/mật khẩu) · `apiKey` · `bearer` · `oauth2` (authorization_code / client_credentials / password; `tokenUrl` có thể ở host khác = SSO trung gian) · `tokenEndpoint` (đăng nhập kiểu riêng: request → extract → inject) · `signature` (md5/sha256) · `sip` (ngoại lệ duy nhất credential xuống trình duyệt – JsSIP). Credential của account chia theo hồ sơ, mã hoá; token mới + `expiresAt` ghi lại ngay (refresh token xoay vòng). Dữ liệu chuyển: `legacy` (tái hiện engine cũ: `parameters` + endpoint auth + `get_token_fields`) cho tới khi dựng tay từng template |
| Làm mới token | `lazy` (mặc định: < 5 phút hết hạn hoặc 401) · `cron` → ⏳ **1 job Cloud Scheduler gọi `/jobs/auth-refresh` mỗi giờ – làm SAU, khi test tới tích hợp cần nó** |
| **Hook** | = **trigger** (callStarted · callEnded · incoming · smsSent · phonepad · iframeLoaded) + **actions[]**: `call` · `sms` · `iframe.open` (nút dùng icon scan, cạnh ô nhập số; chỉ bật khi integrator có custom JS render iframe) · `newTab` (mở `connector.links`, biến mẫu `{{phone}}`…, không `eval`) · `callApi` (gọi endpoint của connector qua relay từ trình duyệt) |
| **iframe** | Giữ tên `iframe` (`tabs[]`: label, uses, script, layout, `legacySteps` = dataFunction/handleCreate/handleTicket cũ chờ chuyển sang custom JS) |
| **webScan** | Thay `GcallsIntegration.json` + `renderTooltip.js`, khai báo trong integrator (hosts, paths, selectors, markClass, autoDetect, actions, userInfo) – **chỉ lưu dữ liệu**; refactor chrome extension **tạm hoãn** |
| webScan – chuyển dữ liệu | Mỗi integrator cũ có host trang / renderTooltip / userInfo → 1 mục (`hosts` = host trang cũ + domain trong `GcallsIntegration.json` gán chắc chắn: integrator chỉ-whitelist mang tên riêng của 1 khách → lấy hết `listDomain`; brand dùng chung → chỉ domain trùng host trang / host API). Mục không có selector gộp thành 1 mục whitelist / tenant. File JSON đọc lúc chạy, không chép domain khách vào repo public. 8 integrator mang tên khách (kynaforkids, cashbar, cashbee688, kimungvay688, midong688, evay688, collectionnice, pcs) **chỉ là whitelist** – không có mã custom callbox |
| SIP (chốt 2026-12-11) | `sipAccount_` → connector SIP: **1 connector = 1 (PBX websocket, SIP domain)** – cùng domain (vd `2-abc.gcalls.vn`) có thể tạo trên 2 PBX khác nhau (gc03-pbx / gc04-pbx.tel4vn.com), bản chất khác nhau, đăng ký song song được cùng máy nhánh. **SBC là cũ, không dùng → bỏ**. `host` = websocket, `config.domain`; thực thể xác thực = máy nhánh: `config.extension` **bắt buộc có, cho phép rỗng**, `secrets.sip.password` mã hoá (exposure client). authProfile `sip` khai báo `fields` để nhập máy nhánh / mật khẩu. Không bắt buộc gán user; `agent.idSip` trỏ tới account không còn = không gán |
| Đổi tên (chốt 2026-12-11) | `connector.accounts` → **`connector.credentials`** (mỗi phần tử = 1 thực thể xác thực: `id, label, config, secrets, senders, users, shareable`), `accountPolicy` → `credentialPolicy` – vì "account" dành cho danh tính personal / business (connector 0.4.0) |
| Thực thể xác thực dùng chung | Mọi account (không riêng SIP) có `shareable` – **mặc định false khi khởi tạo**; chỉ khi bật mới gán được >1 user (rule `connector` chặn khi ghi). Dữ liệu cũ đang dùng chung (9 account SIP) chuyển sang với `shareable: true` để không đổi hành vi |
| ⏸ agentLog (2026-12-11) | **Làm sau**: định nghĩa lại thành hệ log Diagnostic Contextual AAA, user-driven end-to-end (không chỉ theo dõi trạng thái). Mapper `user-service.agentLogs_` + schema `agentLog` 0.2.0 đã có nhưng **chưa ghi** |
| Mô hình danh tính (chốt 2026-12-11) | Bỏ khái niệm **agent** và **isTenant**. **account** (1 người, đăng nhập) và **tenant** là 2 thực thể khác nhau, id khác nhau → chuyển được quyền sở hữu tenant. **user id** = tư cách thành viên (account × tenant): role, team, trạng thái, integrator, SIP…; chỉ tồn tại khi gắn với 1 account; 1 account là member của nhiều tenant, **tối đa 1 user id / (account, tenant, appId)** (chốt). **Chỉ nội bộ** tạo tenant mới và gán owner; chỉ khi tạo tenant mới khởi tạo collection / channel trên Mongo Atlas, Redis, Firestore. Chuyển quyền sở hữu = đổi owner, `idTenant` bất biến. Dữ liệu `agent` (1.0.0, đã ghi) chuyển thành `user` khi làm P2; viết lại kế hoạch P1/P2. **account id chỉ lưu ở Firebase Authentication** (uid) – không có collection `accounts`. Thêm khái niệm **appId**: ngoài omnibox còn app cũ gcallsce tách ra thành **crm** – **chốt C: mỗi app có user id riêng**, 1 user id / (account, tenant, appId); hồ sơ (role, team…) độc lập theo app; `appId` nằm trong custom claims token Firebase để app chỉ nhận token của mình. ⏳ Đề xuất: registry `tenants` toàn hệ thống |
| ⏳ P3 – dọn dữ liệu | Đã ghi (2026-12-11) toàn bộ connector/integrator để làm tiếp, **nhưng còn dữ liệu không còn người dùng** → trước P5: rà từng tenant/integrator/connector (members rỗng, agent đã nghỉ, không có cuộc gọi/hook gần đây, host chết) rồi lưu trữ (`archived`) hoặc xóa, duyệt từng nhóm |
| ⏳ webScan – rà soát | **Trước khi bật extension 2.0: kiểm tra từng host trong `webScan` (DNS + HTTPS như `p3-health`, kèm hoạt động của tenant) để loại bỏ website không còn hỗ trợ** (domain test, ngrok, IP nội bộ, khách đã ngừng) |
| Custom Callbox (mã cứng trong callbox) | Thế hệ 1 của framework; call.gcalls.co phải nâng cấp để chạy theo cấu hình từ integrate.gcalls.co, không deploy lại khi đổi tích hợp |
| **gcallsce** | Là 1 **template** để tạo connector tới `api.gcalls.co` (ghi/đọc dữ liệu gcallsce như mọi connector khác; không bắt buộc) – template dựng sau khi gcallsce sẵn sàng |
| Chrome extension | ⏸ tạm hoãn. Rủi ro đã ghi: phụ thuộc socket.io mobile.gcalls.co, URL JSON viết cứng (DigitalOcean), listener `message` không kiểm tra origin (lộ token), mã thử `onbeforeunload` |

### 10.13 Mô hình danh tính – viết lại P1/P2 (đề xuất 2026-12-11, chờ duyệt) – thay phần mâu thuẫn ở §10.1, §10.4, §12.4

```
Firebase Auth uid = account (1 người / 1 email, không lưu ở Mongo)
      │ 1 ─ n
      ▼
user  (<idTenant>_config, kind user, key = idUser)   unique (account, appId) trong 1 tenant ⇒ (account, tenant, appId)
      ▲ n ─ 1
tenant (global_config, kind tenant, key = idTenant – bất biến; owner = account uid, đổi được)
appId ∈ { omnibox, crm }  – mỗi app có user id riêng, hồ sơ riêng
```

| Thực thể | Nơi lưu | Trường chính | Ghi chú |
|---|---|---|---|
| account | Firebase Authentication | uid, email, providers (email link, `oidc.<realm>`) | không có collection; liên kết nhiều provider cùng email = 1 uid |
| tenant | `global_config` `kind: tenant`, key idTenant | `name`, `owner` (uid), `status` active/suspended, `apps[]`, `auth.oidc`, `createdBy` (nhân viên nội bộ) | **chỉ nội bộ** tạo (`tenantCreate`) + gán owner (`tenantOwnerSet`); tạo xong mới khởi tạo `<id>_config` + index, collection giao dịch, kênh Redis, đường dẫn Firestore / RTDB. Thay `kind: callcenter` trong `<id>_config` (bảng RAM `tên → idTenant` đọc từ đây) |
| user | `<idTenant>_config` `kind: user`, key idUser | `appId`, `account` (uid), `email` (bản sao để tra cứu), `name`, `idRole`, `idTeam`, `isLeader`, trạng thái…  (gộp từ `agent`) | luôn có `account` ⇒ mời thành viên = lấy / tạo uid theo email trước rồi mới tạo user; index unique một phần `(v1.account, v1.appId)` với `_m.isArchived: false` |
| thành viên tích hợp | `integrator.members`, `connector.credentials[].users` | idUser | không đổi – giữ `_id` cũ |

- **Bỏ kind `agent`** (1 734 doc đã ghi, 1.0.0): gộp vào `user` cùng `_id`; sau khi `user` ghi xong và so khớp → xoá doc `agent` (cần duyệt).
  Function `agentGet/agentList` → `userGet/userList` (route tương thích `GET /agents/all` giữ cho tới P5).
- **Claim token**: `apps: { "<appId>": { "<idTenant>": "<idUser>" } }` (thay `tenants: {…}` ở §12.4; giới hạn 1000 byte).
  `POST /auth/session` nhận thêm `appId`; app chỉ chấp nhận token có claim của chính nó.
- **Chuyển dữ liệu P2 (thứ tự):**
  1. `access-service.callcenter` (26) → `global_config` `kind: tenant` (`apps: ["omnibox"]`, `realm` → `auth.oidc` `enabled: false`, owner ⏳).
  2. Tạo sẵn Firebase Auth uid cho mỗi email của user chưa archive (Admin SDK `importUsers`, không mật khẩu, không gửi mail) ⏳ cần duyệt.
  3. `access-service.user` (1 739) + `kind: agent` → `kind: user` `appId: "omnibox"`, `account` = uid bước 2; user `deleted` → `isArchived`.
  4. Xoá `kind: agent`, dựng lại bản chiếu `directory` (`agents` → `users`).
  5. `key`, `endpoint`, `button`, `confirm` như bảng P2 cũ (đổi `agent` → `user`); `reminder` (835) thuộc crm → để cho app crm.
- ⏳ **Cần chốt:** owner của 26 tenant chuyển sang (đề xuất: user có role cao nhất, tạo sớm nhất – trình danh sách để duyệt,
  hoặc để trống chờ nội bộ gán); có tạo sẵn uid (bước 2) hay chỉ gắn uid ở lần đăng nhập đầu (khi đó user cũ tạm chưa có `account`,
  vi phạm quy tắc "user phải có account").

### 10.14 Lưu lượng tích hợp thực tế qua mobile.gcalls.co (khảo sát 2026-12-11, Cloudflare Logs)

Nguồn: Cloudflare Logs (zone gcalls.co, gói Free) – **chỉ giữ ~30 ngày** (từ ~12/11/2026; truy vấn tối đa 4w4d), không có
dữ liệu 1 năm. Mỗi truy vấn chỉ xem được 50 dòng mới nhất → đây là **có/không** dùng trong 30 ngày, không phải số đếm đầy đủ.
Muốn đủ 1 năm cần log máy chủ gốc (mobile.gcalls.co / webservice.gcalls.co) nếu còn.

**mobile.gcalls.co – có lưu lượng 30 ngày:**

| Route | Template cũ → endpoint thấy được |
|---|---|
| `POST /integration/:tpl/endpoint/:name` | `zoho`: create_object_zoho, search_contact_zoho (nhiều nhất) · `hubspot`: search_contact, search_company, search_owner, get_owner, search_tickets, get_recent_deals, get_associations_deals, post_engagement · `pancake`: search_contact_pancake, search_order_pancake, get_info_store_pancake · `freshsales`: search_contact_freshsales, get_object_freshsales, create_contact_freshsales · `freshdesk`: get_tickets_freshdesk · `vietguy`: send_sms · `api`: hook_confirmed |
| `GET /nexmo/inbound-sms` | webhook SMS đến (không xác thực người dùng) |
| ngoài tích hợp (P5) | `/session`, `/socket.io/`, `/calllog`, `/calllogs/phone/:phone`, `/contacts/search` |

**mobile.gcalls.co – không thấy trong 30 ngày:** `/ua/integration/*`, `/integrator/*`, `/hubspot/*` (route riêng cũ),
`/vietguy/sms`, `/nhanh/*`, `/sapo/*`, `/mio/*`, `/fpt/*`, `/template*`; `/integration/{pipedrive, zendesk, getfly, pages,
zohodesk, bitrix*, sapo*, infobip, gapit, 1office, salesforce, odoo}`.

**⚠ webservice.gcalls.co/g/api (gcallsce) cũng phục vụ tích hợp – phải tính khi cutover:**
`POST /g/api/integrator/search_contact_{pipedrive, zendesk, bitrix}`, `POST /g/api/integration/gosu/endpoint/info_cs`,
`GET /g/api/integrations/{integrator, templates, endpoints}`, `GET /g/api/hubspot/contact/:id`,
`GET /g/api/mio/get-investor-by-phone`, `GET /g/api/nexmo/`, `GET /g/api/templates/all`.

**Bao phủ trên integrate.gcalls.co (đề xuất):**
- Route tương thích `POST /integration/:tpl/endpoint/:name` → tra connector theo tên template cũ (`spec.from` / `mergedFrom`)
  + tên endpoint cũ (kể cả bản đổi `~k`) → relay `callApi`; giữ tới khi call.gcalls.co và extension dùng hooks mới.
- `GET /nexmo/inbound-sms` → route công khai, xác thực theo chữ ký / khoá Nexmo, ghi giao dịch `sms`.
- Nhóm `webservice /g/api/*` (pipedrive, zendesk, bitrix, gosu, mio, hubspot contact) thuộc gcallsce → hỏi lại phạm vi trước P5.

### 10.15 Chiến lược cutover (kế hoạch người dùng 2026-12-11)

```
TRƯỚC                                        SAU
b-command / b-filter / m-access              b-command / b-filter / m-access
  ├─► customer-service (Mongo cũ)              ├─► customer-service (Mongo cũ – GIỮ)
  ├─► user-service      (Mongo cũ)             └─► integrate.gcalls.co ─► Atlas `omnibox`
  └─► third-party-service (Mongo cũ)               (thay mọi đọc/ghi user-service + third-party-service)
Tiêu chí thành công: I/O của từng lời gọi giống hệt trước khi đổi.
```

**Tiêu chí nghiệm thu (chốt lại 2026-12-11):** **không sửa b-filter-service**. Chạy nó trên laptop 2 lần với cùng
checklist API × mọi tổng đài: (A) kết nối **Mongo production**, (B) kết nối **Atlas của integrate** thay cho Mongo production.
Bỏ qua usecase đụng `customer-service`. Hai report giống nhau ⇒ integrate đáp ứng. Lệch ⇒ chỉnh (hạn chế) cấu trúc dữ liệu
trên Atlas + mã integrate, **cuốn chiếu từng route** cho tới khi phủ hết b-filter. Cách chạy: §14b.

**Chốt 2026-12-11:** (1) **chuyển TOÀN BỘ tổng đài** (67, không chỉ 26 có tích hợp – thay §5.1); (2) Mongo cũ chỉ whitelist laptop → kéo dữ liệu / kiểm kê chạy **dưới local** theo §14; (3) **`access-service` cũng chuyển** (m-access thôi dùng DB cũ cho callcenter / user / confirm / key / button / endpoint – chuyển đổi theo P2 §10.13).

### 10.6 Cần chốt trước P0 (cập nhật 2026-12-10)

| # | Vấn đề | Chốt |
|---|---|---|
| 1 | Mốc `timeNumber` | ✅ **UTC** (`2026-01-01T00:00:00Z`); dữ liệu trước 2026 dồn vào `<idTenant>_000000000` |
| 2 | Nguồn `apiKey` | ✅ **giữ nguyên giá trị cũ** để đối chiếu với hệ thống cũ; được đổi tên trường, không đổi giá trị |
| 3 | Ngưỡng collection giao dịch (đề xuất 200 000 doc / 32 MB), số mục `_h` (đề xuất 50) | ⏳ hỏi lại khi làm tới |
| 4 | Nơi ghi agent/role/team/user/callcenter (integrate / chỉ đọc / gcallsce + đồng bộ) | ⏳ hỏi lại **từng thực thể** khi làm tới |
| 5 | ~~7 collection provider~~ | ✅ chốt 2026-12-09: bộ `integrator` + `template` (§10.1a), trường cũ giữ trong `v1` kèm `v1.legacy` |
| 6 | `reminder` giữ ở omnibox hay trả về gcallsce | ⏳ hỏi lại khi làm P2 |
| 7 | User Atlas cho integrate | ✅ tạm dùng `gad` (đổi sang user riêng sau) |
| 8 | Multi-tenancy Identity Platform (đang bật từ 08/12) | ⏳ hỏi lại khi làm tới |

---

## 11. Quy hoạch lại kênh Redis (gcallsce – chỉ áp dụng khi chạy lại máy chủ gcallsce)

Hiện **không dùng máy chủ gcallsce**, nên phía omnibox **không còn Redis** (thay bằng Firestore/RTDB, §12). Mục này ghi lại
phương án cho gcallsce nếu chạy lại, và các lỗi đang có trong code cũ.

### 11.1 Hiện trạng – lộn xộn và lộ dữ liệu

- m-web, m-mobile `PSUBSCRIBE *`: mọi node nhận **mọi** message của **mọi** tổng đài; tên kênh theo loại sự kiện
  (`agentUpdated`, `hubspotUpdated`, `integratorChanged`, … khoảng 30 kênh).
- Mọi message được phát cho cả tổng đài: `io.to(idCallcenter).emit('message', {type: channel, message})`
  (m-web `server/lib/pubsub.js:602`, m-mobile `lib/pubsub.js:303`) → `recordFetched` (link ghi âm), `smsInbound` (số điện
  thoại, nội dung SMS) của một agent tới **mọi agent** trong tổng đài.
- `io.emit(msg.data.creator, {smsData…})` (m-web `pubsub.js:593`) và `webDirectUserEmit` → `io.emit(target, …)`: phát cho
  **mọi socket của mọi tổng đài** trên node, tên sự kiện là userId.
- Relay extension ↔ callbox theo room `tabId` không kiểm tra tab có thuộc user.

### 11.2 Phương án – 3 tầng, tên sự kiện nằm trong payload

Quy ước tên theo §10.1: tiền tố `omnibox:`, idTenant trong hash tag `{<idTenant>}` (dấu `{}` là ký tự thật).

| Tầng | Kênh Redis = room socket.io | Dùng cho |
|---|---|---|
| user | `omnibox:{<idTenant>}:<idUser>` | sự kiện riêng một người |
| tổng đài | `omnibox:{<idTenant>}` | sự kiện cả tổng đài cần biết |
| hệ thống | `omnibox:sys:<topic>`; giữ nguyên `contacthub:*`, `bull:*` | bên tiêu thụ là service (b-filter, m-api, contacthub, m-access) |

Payload chung: `{ v:1, id:<eventId uuid>, type, ts, src, tenant, user, data }`.

| Kênh cũ | Kênh mới |
|---|---|
| `socketConnected`, `socketDisconnected`, `callingToggled`, `agentStatusUpdated` | `omnibox:sys:presence` (m-access gom trạng thái) |
| `callcenterStatusUpdated` | `omnibox:{<t>}` |
| `agentUpdated` | `omnibox:{<t>}` (danh sách agent) + `omnibox:{<t>}:<u>` (SIP, quyền của chính người đó) |
| `integratorChanged/Deleted`, `hubspot*`, `vietguy*`, `fpt*`, `sapo*`, `nhanh*`, `mio*`, `nexmo*` | `omnibox:{<t>}` `type:"config"`, `data:{kind, op, id}` (16 kênh → 1) |
| `recordFetched`, `smsInbound`, `callButtonInfo`, `webDirectUserEmit`, `signin/pushout/logout`, reminder | `omnibox:{<t>}:<u>` (chỉ người đó) |
| relay extension ↔ callbox | `omnibox:{<t>}:<u>` + `tabId` trong `data`, room `tab:{tabId}` sau khi xác minh tab thuộc user |
| `contacthub:cache-inv`, `contacthub:sync-window`, `bull:*` | giữ nguyên |

Node m-web `SUBSCRIBE` đúng kênh user/tổng đài khi socket đầu tiên của user/tổng đài vào, `UNSUBSCRIBE` khi socket cuối rời
(đếm tham chiếu) – không còn `PSUBSCRIBE *`. Tên sự kiện socket gửi cho client giữ nguyên → f-contact-app không phải sửa.
Chuyển không gián đoạn: `publishEvent(scope, type, data)` phát song song kênh cũ + mới → m-web, m-access chuyển sang kênh mới
→ bỏ kênh cũ. Pub/sub vẫn có thể mất message khi node mất kết nối: client tải lại dữ liệu khi kết nối lại.

---

## 12. Chuyển tải sang Firestore / RTDB – call.gcalls.co làm việc trực tiếp

**Nguyên tắc (đã chốt 2026-12-09):** call.gcalls.co đọc/ghi **Firestore + Realtime Database** trực tiếp. integrate.gcalls.co
(Cloud Run, tính tiền theo request; WebSocket bị tính suốt thời gian mở kết nối) chỉ dùng cho:

1. **Xác thực lần đầu**: nhận Firebase ID token → xác định tổng đài + user → gắn custom claim (`tenant`, `role`, `idUser`)
   → ghi sẵn / làm mới bản chiếu cấu hình trên Firestore → trả cấu hình cho client.
2. **Công tác admin**: CRUD cấu hình, **thay đổi hàng loạt** → ghi Mongo Atlas (nguồn chuẩn) + ghi sẵn bản chiếu Firestore.
3. **Job đợt** (Cloud Scheduler, ví dụ 15 phút/lần): đẩy dữ liệu giao dịch từ Firestore sang Mongo (`insertMany` vào
   collection giao dịch §10.1), xoá bản trên Firestore bằng TTL.

Redis và Mongo **không** mở cho trình duyệt (Redis không phân quyền theo user/tổng đài; Atlas Data API đã EOL 30/09/2025).

### 12.1 Tương tác của call.gcalls.co

| Tương tác (mobile.gcalls.co cũ) | Sau refactor | Cloud Run |
|---|---|---|
| `/signin`, `/session` | Firebase Auth (email link mặc định; Keycloak OIDC nếu tổng đài đã bật, §12.4) + 2 request integrate lần đầu (`options`, `session`); sau đó đọc doc Firestore | 1–2 lần/phiên |
| `/agents/all` | Firestore `<t>_config/directory` (1 doc) + RTDB `omnibox/<t>/status` | 0 |
| `PUT /agent/status`, socket trạng thái | RTDB `omnibox/<t>/status/<u>` (client ghi, `onDisconnect()` → offline) | 0 |
| lịch sử trạng thái (`agentLogs`) | client ghi thêm `<t>_agentLogs/<auto>` → job đợt → Mongo | 1/đợt |
| ghi calllog | client ghi `<t>_calls/<callId>` (idempotent theo callId) → job đợt → Mongo | 1/đợt |
| bảng giám sát (`callcenterStatusUpdated`) | listener RTDB `omnibox/<t>/status` | 0 |
| sự kiện riêng (`smsInbound`, `recordFetched`, `callButtonInfo`) | `<t>_inbox/<eventId>` (trường `user`) (TTL 7 ngày); bên phát là webhook → integrate, hoặc widget click-to-call ghi trực tiếp (App Check) | theo sự kiện |
| relay extension ↔ callbox | `postMessage` / `BroadcastChannel` trong trình duyệt | 0 |
| gọi CRM ngoài, gửi SMS | client gọi trực tiếp bằng cấu hình nhận lúc xác thực lần đầu; **ngoại lệ** đi qua integrate: nhà cung cấp chặn CORS hoặc chỉ có `http://` (vd. vietguy `http://cloudsms.vietguys.biz:8088` – trình duyệt chặn mixed content), hoặc secret không được lộ cho agent | chỉ ngoại lệ |
| job định kỳ | Cloud Scheduler → integrate; job idempotent, không cần khoá | theo lịch |

### 12.2 Dữ liệu trên Firestore (database `(default)`) / RTDB

Quy ước tên theo §10.1 (`<t>` = idTenant, `<u>` = idUser).

| Đường dẫn | Nội dung | Ai ghi |
|---|---|---|
| `<t>_config/tenant` | cấu hình tổng đài gộp 1 doc (callcenter, integrator gồm SIP/SMS/CRM bỏ `fields`, template, endpoint cần dùng) | integrate (Admin SDK) |
| `<t>_config/directory` | danh sách agent/role/team gộp 1 doc | integrate |
| `<t>_config/user_<u>` | hồ sơ, role, quyền | integrate |
| `<t>_secrets/<u>` | SIP (cả mật khẩu – softphone cần để đăng ký), credential tích hợp được phép giao cho client | integrate; chỉ chính user đọc |
| `<t>_inbox/<eventId>` (trường `user`) | sự kiện riêng, TTL | integrate / webhook; user chỉ sửa cờ đã đọc |
| `<t>_calls/<callId>`, `<t>_agentLogs/<auto>` | giao dịch chờ đẩy sang Mongo, TTL sau khi đẩy | client (Rules kiểm `tenant`, `idUser`, kiểu trường) |
| RTDB `omnibox/<t>/status/<u>` | trạng thái online / Ready / Break / DND | chính user |

Rules: phần trước dấu `_` đầu tiên của tên collection phải nằm trong claim `request.auth.token.tenants` (§12.4), idUser lấy từ `tenants[<t>]`; doc cấu hình chỉ Admin SDK ghi; client chỉ ghi trạng thái,
giao dịch và cờ inbox của chính mình. Chi phí: Firestore tính theo số document đọc/ghi (mỗi thay đổi = 1 lần đọc **cho mỗi
listener**) → gộp cấu hình thành ít doc, bật cache offline; trạng thái online đặt ở RTDB (tính theo băng thông, có
`onDisconnect`) thay vì Firestore.

### 12.3 Ảnh hưởng tới kế hoạch §10

- Bỏ phần "báo service khác qua Redis / `cache-inv` / `epoch`" → thay bằng **ghi sẵn bản chiếu Firestore** sau mỗi lần ghi
  cấu hình (P0 thêm `src/projection.ts`).
- Collection giao dịch trên Mongo ghi theo **đợt** từ Firestore; tính ngưỡng tạo collection mới theo đợt.
- P0 thêm endpoint xác thực lần đầu (xác thực bằng Firebase ID token, không dùng `apiKey` trong URL) và job đợt.
  Route `/:idTenant/:idUser/:apiKey/:adapterName/:functionName` giữ cho admin, thay đổi hàng loạt và so I/O.
- P5: `sessionCompose` → doc Firestore + Rules; các function đọc vẫn giữ để so I/O và cho admin.

### 12.4 Đăng nhập plug-and-play – Firebase Auth, Keycloak tuỳ chọn (chốt 2026-12-10)

Nguyên tắc: tổng đài **chưa cấu hình (hoặc cấu hình sai) Keycloak vẫn đăng nhập bình thường**. Bật, đổi realm hay nâng cấp
Keycloak sau này chỉ là sửa `v1.auth` của `kind: callcenter` + khai báo provider trên Firebase, **không chuyển dữ liệu user**.

- Cấu hình trong `<idTenant>_config` `kind: callcenter`:
  ```json
  "v1": { "auth": { "oidc": { "enabled": false, "providerId": "oidc.<realm>",
                             "issuer": "https://auth.gcalls.co/realms/<realm>" } } }
  ```
  Thiếu `auth`/`oidc`, `enabled: false`, hay `providerId` chưa có trên Firebase → chỉ dùng phương thức mặc định.
  Lúc chuyển dữ liệu: `realm` cũ (26/26 tổng đài có) điền sẵn vào `oidc` với `enabled: false`.
- **Phương thức mặc định – Firebase email link** (không mật khẩu, không cần Identity Platform). Mật khẩu cũ nằm trong
  Keycloak, không có trong Mongo nên không chuyển được; ai muốn có thể đặt mật khẩu Firebase sau lần đăng nhập đầu.
- Luồng:
  1. call.gcalls.co mở bằng `?tenant=<tên tổng đài>` (như m-mobile) hoặc tổng đài nhớ từ lần trước (localStorage).
  2. `GET integrate /auth/<tenant>/options` (công khai, cache RAM + header cache) → `{ idTenant, methods, providerId? }`;
     không trả thông tin user. integrate tra `tên → idTenant` trên bảng RAM (§10.1).
  3. Luôn có "Gửi link đăng nhập qua email"; có `oidc` bật thì thêm nút Keycloak (`OAuthProvider(providerId)`).
     Keycloak lỗi / không phản hồi → user vẫn dùng email link.
  4. `POST integrate /auth/session` với Firebase ID token + idTenant: kiểm `email_verified`, tìm `kind: user` chưa archive
     theo email trong `<idTenant>_config`; nếu đăng nhập bằng OIDC thì issuer phải khớp `v1.auth.oidc.issuer` của đúng
     tổng đài đó (chặn dùng realm tổng đài A để vào tổng đài B). Gắn claim, ghi sẵn doc Firestore (§12.2), trả cấu hình lần đầu.
- **Claim**: `tenants: { "<idTenant>": "<idUser>" }` – một email ở nhiều tổng đài thì nhiều mục (giới hạn claim 1000 byte,
  đủ ~20 tổng đài); đổi tổng đài không phải đăng nhập lại. Rules lấy idTenant từ tên collection (§12.2).
- **Một Firebase user cho mỗi email**: để mặc định "liên kết tài khoản cùng email"; email link và Keycloak của cùng một
  email dùng chung uid (bắt `auth/account-exists-with-different-credential` → `linkWithCredential`). Vì thế dùng mỗi
  realm một provider `oidc.<realm>`, **không** dùng multi-tenancy của Identity Platform (tách uid theo tenant).
- **Bật Keycloak cho một tổng đài sau này**: (1) nâng Identity Platform (lần đầu; OIDC tính phí theo MAU – kiểm bảng giá),
  (2) tạo provider `oidc.<realm>` + client Keycloak (confidential, code flow, redirect
  `https://<firebase-project>.firebaseapp.com/__/auth/handler`, mapper `email`, `email_verified`),
  (3) `tenantAuthSet` đặt `enabled: true`. Tắt / đổi realm: làm ngược lại, user không đổi.
- **Giai đoạn đầu (P0–P5) chỉ dùng email link**: chưa cần Identity Platform, chưa cần biết Keycloak chạy ở máy chủ nào
  khi không dùng máy chủ gcallsce. Cần: thêm `call.gcalls.co` vào Authorized domains, cấu hình mẫu email gửi link.

## 14. Chạy dưới local (laptop – Mongo cũ chỉ whitelist IP laptop) – 2026-12-11

Cần: `mongosh`, MongoDB Database Tools (`mongodump`, `mongorestore`), `gpg`, `node`, Docker (hoặc `mongod` 5.0), mã nguồn
`~/gcalls/{m-access-service,b-filter-service,b-command-service}`. Passphrase 1config đặt vào `ONECONFIG_GPG_PASSPHRASE`.
Không commit dump / file đã giải mã; các script tự dọn thư mục tạm.

```
laptop ──mongodump (chỉ đọc)──► Mongo cũ (Bizfly, 4 DB) 
   │  mongorestore
   ▼
mongod local :27099 ──mongo-stage (omx__*)──► mongorestore --drop ──► Atlas (4 DB gốc) ──CI migrate──► Atlas `omnibox`
```

**Bước 1 – kiểm kê 3 service** (gửi kết quả cho Claude để lập API nội bộ dạng cũ, §10.15):
```bash
cd ~/gcalls/omnibox/b-omnibox
bash scripts/inventory-services.sh ~/gcalls > inventory-services.md   # chuỗi giống bí mật đã che
```

**Bước 2 – kéo bản mới của Mongo cũ về local** (toàn bộ tổng đài, không lấy `customer-service`):
```bash
docker run -d --name omx-local -p 127.0.0.1:27099:27017 mongo:5.0      # hoặc mongod 5.0 --port 27099
bash scripts/mongo-pull.sh                                             # mongodump Mongo cũ → mongod local
```

**Bước 3 – thử dung lượng / số collection, rồi đẩy lên Atlas**:
```bash
NOW=now AGENTLOG_DAYS=0 bash scripts/mongo-migrate.sh --stage-only --all-tenants   # chỉ dựng omx__* + manifest
NOW=now AGENTLOG_DAYS=0 bash scripts/mongo-migrate.sh --all-tenants --drop          # thay 4 DB cũ trên Atlas
```
- `AGENTLOG_DAYS=0`: bỏ `agentLogs_*` (agentLog làm sau – §10.12b) để không vượt **500 collection** của Atlas Free
  (script dừng nếu tổng > 480, tính cả DB `omnibox`).
- Xong: cập nhật `1config/mongo/manifest.json` bằng `mongo-manifest.json` vừa sinh, mã hoá lại `1config.tar.gpg`.

**Bước 4 – chuyển đổi sang `omnibox` (CI, như cũ)**: chạy lại `migrate` P1 (`user-service.agent_`, `role_`, `team_`)
và P3 (`third-party-service.integrator`, gồm SIP) cho toàn bộ tổng đài → schema-sync → explain. P2 (`access-service`)
sau khi chốt 2 điểm ở §10.13 (owner của tenant, tạo sẵn uid Firebase).

**Bước 5 – trước khi bật cờ (§10.15)**: chặn ghi ngắn → lặp lại bước 2–4 (đồng bộ phần mới) → bật cờ.

## 14b. Nghiệm thu b-filter-service trên laptop (không sửa b-filter) – 2026-12-11

```
                 bfilter-requests.jsonl (checklist: mọi API × mọi tổng đài)
                                │
          ┌─────────────────────┴──────────────────────┐
  Lần A: b-filter @ localhost                 Lần B: b-filter @ localhost (cùng mã, chỉ đổi chuỗi kết nối)
     └─► Mongo production (SRV cũ)               └─► Atlas: DB dạng cũ do integrate DỰNG từ `omnibox`
  bfilter-run --label prod                     bfilter-run --label integrate
     └─► bfilter-runs/prod/{out,report.md}       └─► bfilter-runs/integrate/{out,report.md}
                                └──── bfilter-diff ───► diff-report.md  (✔ 0 lệch trong phạm vi = đạt)
```

**Điều kiện để phép so có ý nghĩa**
- ⚠ Trên Atlas hiện có 4 DB cũ là **bản sao thô** → lần B sẽ đạt "giả". Trước lần B phải thay chúng bằng **bản dựng của
  integrate**: `user-service.{agent_,role_,team_,sipAccount_}<t>`, `third-party-service.{integrator,template,endpoint,…}`,
  `access-service.{callcenter,user,…}` sinh lại từ `omnibox` (bản chiếu chỉ-đọc, cập nhật khi integrate ghi). Đây là phần
  "điều chỉnh hạn chế" – mô hình mới trong `omnibox` giữ nguyên; lệch ở đâu sửa bản chiếu / mapper ở đó.
- Chỉ đổi **chuỗi kết nối** của b-filter (env / file cấu hình), không sửa mã. Nếu b-filter dùng 1 chuỗi cho cả 5 DB thì ở
  lần B mọi usecase `customer-service` sẽ lỗi – đúng như loại trừ. Nếu cấu hình cho phép chuỗi riêng theo DB thì giữ
  `customer-service` → production để các usecase join vẫn so được (ghi rõ trong report).
- ⚠ Driver Mongo của b-filter phải hỗ trợ **MongoDB 8.0** (Atlas). Driver quá cũ → lần B lỗi kết nối, không phải lỗi dữ liệu.
- ⚠ Dữ liệu trôi: chạy A ngay trước khi kéo dữ liệu (§14 bước 2–4) rồi chạy B ngay sau khi dựng xong; lệch do bản ghi
  sửa sau mốc kéo thì kéo lại, không tính lỗi.

**Các bước trên laptop** (trong `~/gcalls/omnibox/b-omnibox`)
1. Chạy b-filter-service local, trỏ Mongo production (cách cấu hình theo README / `config/mongodb.js` của b-filter, không sửa mã).
2. Lập **checklist** + **input cho mọi tổng đài** – dùng Claude Code tại `~/gcalls` với prompt:
   > Đọc mã `b-filter-service` (route, `config/mongodb.js`, `model/*Service.js`). Lập `bfilter-checklist.md`: mỗi API
   > (method, path, query/body, DB + collection đụng tới, có đụng `customer-service` không). Rồi viết
   > `b-omnibox/bfilter-requests.jsonl` theo định dạng ở đầu `scripts/bfilter-run.mjs` (`id, route, tenant, method, path,
   > query, body, headers, db`): với **mỗi tổng đài** trong `access-service.callcenter` của Mongo production
   > (`MONGO_SRV_LEGACY`, chỉ đọc), mỗi API ít nhất 1 request với tham số thật (id agent / role / team / sip / integrator,
   > email user, tên template, endpoint…) + 1 request tham số không tồn tại. Không in mật khẩu / token ra màn hình.
   Gửi lại `bfilter-checklist.md` (không gửi `bfilter-requests.jsonl` nếu chứa email/số điện thoại).
3. Lần A: `node scripts/bfilter-run.mjs bfilter-requests.jsonl --base http://localhost:<port> --label prod`.
4. Đổi chuỗi kết nối của b-filter sang Atlas (`MONGO_SRV` trong 1config), khởi động lại; lần B:
   `node scripts/bfilter-run.mjs bfilter-requests.jsonl --base http://localhost:<port> --label integrate`.
5. `node scripts/bfilter-diff.mjs prod integrate` → dán `bfilter-runs/prod/report.md`, `bfilter-runs/integrate/report.md`,
   `bfilter-runs/diff-report.md` cho Claude (chỉ số đếm + đường dẫn trường lệch, không có dữ liệu khách).
6. Claude sửa bản chiếu / mapper trên integrate cho các route ✘ → chạy lại 4–5 → lặp tới khi ✔ toàn bộ route trong phạm vi.

---

## 13. Câu hỏi để lại – giải quyết khi làm đến

1. **Đáp án mẫu để so I/O**: mobile.gcalls.co (và auth.gcalls.co / record.gcalls.co) còn chạy không khi không dùng máy chủ
   gcallsce? Nếu không: so function mới với dữ liệu cũ trên Atlas (§9) bằng `deno test` thay cho console trình duyệt.
2. **Mẫu SMS và danh bạ của tổng đài không có CRM ngoài** (`customer-service.template_*`, `contact_*` đã xoá khỏi Atlas,
   còn trong backup): đưa `template_` về `<t>_config` (`kind: smsTemplate`) hoặc doc Firestore của tổng đài; danh bạ bỏ
   hay chuyển một phần sang Firestore.
3. **Nguồn link ghi âm** (`recordFetched`): b-record-service (record.gcalls.co) còn chạy không; nếu không, f-callbox lấy
   link ghi âm từ PBX hay integrate.

Các điểm cần chốt trước P0 vẫn ở §10.6.
