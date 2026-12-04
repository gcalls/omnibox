# Ghi chú: tuỳ biến CRM theo khách hàng đã gỡ khỏi f-callbox (1.1.0)

## Vì sao gỡ

`src/customCallbox/<integrator>/` và `src/customCrmFunction/` được webpack **build chung vào callbox.gcalls.co**:
`import(\`../customCallbox/${integrator}/…\`)` và `require(…/function)` kéo mọi thư mục vào bundle. Hệ quả: mỗi khách
hàng mới hoặc mỗi lần sửa tuỳ biến đều phải build và deploy lại callbox. Callbox lẽ ra phải hạn chế deploy nhất có
thể, đồng thời mã nguồn công khai lại lộ danh sách khách hàng và logic riêng của họ.

Đúng quy hoạch, phần này thuộc **integrator trong m-integrate-service**, hoặc nếu bắt buộc chạy phía trình duyệt thì là
**script CDN trong `1static`**, được nạp lúc chạy theo cấu hình integrator. Không build vào f-callbox.

## Đã làm

| Trước | Sau |
| --- | --- |
| `src/customCallbox/default/` | chuyển thành `src/integration/` (engine tích hợp dùng chung, cấu hình từ portal) |
| `src/customCallbox/{hubspot,nhanhv1,sapo,bitrixselfhost}/` | xoá: các template này đi qua `src/integration` |
| `src/customCallbox/{globish,gimasys,vinuni}/` (riêng khách hàng, đã là code chết) | xoá |
| `src/customCallbox/salesforce/<id integrator>/` (20 thư mục: function, showInfo, sms) | xoá |
| `src/customCallbox/icons/` | xoá (không còn dùng) |
| `src/customCrmFunction/<khách hàng>.js` (custom function Freshsales) | xoá, thay bằng hook `window.gcallsCustomFunctions` |
| `getAudioDuration` (nằm trong hubspot/function) | chuyển sang `src/services/sharedFunction.tsx` |
| `idCallcenter` hardcode trong `setCallName`, nhạc chuông riêng cho 1 integrator Salesforce | xoá |
| Khai báo `REACT_APP_*_TENANT_ID`, `REACT_APP_LOG_MISSED_USER_ID_*`, script Open CTI comment theo org khách hàng | xoá |

`integrator` trong `components/index.tsx` giờ chỉ là **loại template** (`default | hubspot | nhanhv1 | salesforce`,
không kèm `/<id>`). Biến này chỉ dùng để bật/tắt hành vi giao diện (Salesforce Open CTI: click-to-dial, panel
softphone; bảng thông tin). Mọi logic CRM (`getDataIframe`, `saveLogCRM`, `savePreLogCRM`, `createSMSNote`, `ShowInfo`)
luôn import tĩnh từ `src/integration`.

## Ảnh hưởng cần xử lý tiếp

1. **Salesforce (20 integrator):** mất `function.js`, `showInfo` và `sms` riêng (ghi Task/Activity, màn hình thông tin
   theo object, SMS IRIS/brandname riêng). Open CTI vẫn chạy; SMS IRIS vẫn bật qua `SMSBOX` chung. Ghi log CRM chỉ
   còn đúng nếu integrator có cấu hình `dataFunction/logFunction/preLogFunction/smsFunction` trên portal.
2. **Hubspot, Nhanh.vn v1:** từ code riêng chuyển sang engine chung. Cần khai báo endpoint/function tương ứng cho
   template trong m-integrate-service (`/integration/<template>/endpoint/<endpoint>`) và cấu hình portal, nếu không sẽ
   không tìm được contact và không ghi engagement/note.
3. **Custom function (Freshsales):** cấu hình portal gọi hàm theo tên (`customFunction(pFunctionName, …)`). Hàm giờ
   lấy từ `window.gcallsCustomFunctions`. Chưa có script nạp vào thì hàm trả `undefined` và ghi `gdebug`. Cách làm:
   một file CDN trong `1static` (vd. `Integration/<integrator>/functions.js`) gán
   `window.gcallsCustomFunctions = { tenHam(v1, v2, v3, v4) { … } }`, và callbox nạp file đó theo cấu hình integrator
   (`CDN.load`, `src/lib/gCdn.js`).
4. **Đặt tên người gọi theo callcenter** (trước đây hardcode 2 `idCallcenter`): đưa thành cấu hình integrator, vd.
   `info.setNameFromContact`.

## Hướng làm ở m-integrate-service

- Mỗi tuỳ biến trở thành **endpoint của integrator** (server-side), callbox chỉ gọi
  `/integration/<template>/endpoint/<endpoint>` qua `apiIntegration2`. Không còn logic CRM riêng phía trình duyệt.
- Phần buộc phải chạy ở trình duyệt (render bảng thông tin, auto-fill form) thì dùng script CDN `1static` có phiên
  bản. Callbox chỉ đọc URL từ cấu hình integrator, nên thêm khách hàng không phải deploy lại callbox.
- Ưu tiên: Salesforce (20 integrator) → Hubspot → Nhanh.vn v1 → Freshsales custom function.

## Lấy lại mã cũ để chuyển

Mã gốc còn trong lịch sử git, ở commit ngay trước khi gỡ:

```bash
git ls-tree -r --name-only ce995ec -- f-callbox/src/customCallbox f-callbox/src/customCrmFunction
git show ce995ec:f-callbox/src/customCallbox/hubspot/function.js
git archive ce995ec f-callbox/src/customCallbox f-callbox/src/customCrmFunction | tar -x -C <thư mục tạm>
```

> **Trước khi dọn lịch sử git** (xoá dữ liệu khách hàng khỏi history), phải lưu bản `git archive` ở trên vào nơi
> riêng tư (vd. `1config` của m-integrate-service) để không mất mã nguồn cần chuyển.

## Việc còn lại – ghi lần cuối (tạm dừng f-callbox, ưu tiên `sdk/call`)

1. **Chưa deploy bản 1.1.0 này cho khách hàng Salesforce (20 integrator), Hubspot, Nhanh.vn v1** cho tới khi phần
   tuỳ biến của họ đã chuyển sang m-integrate-service / 1static (mục "Ảnh hưởng cần xử lý tiếp" ở trên).
2. **SDK gọi điện:** f-callbox vẫn dùng npm `@devops_gcalls/gcalls-web-sdk` 1.1.38 (bắt buộc CouchDB qua
   `databaseConfigurations`). SDK mới nằm ở `sdk/call`, nạp qua CDN `https://sdk.gcalls.co/call/<version>/sdk-callpack.js`.
   API mới trung tính, **không tương thích 1.x**, nên khi chuyển cần:
   - `new Calllog({configuration, eventHandlers, databaseConfigurations})` → `new Callpack({ sip: { uri, password, sockets }, storage })`;
     `register()` → `start()`, `terminate()` → `hangup()`, `muteCalls()` → `mute()`.
   - Header SIP riêng (`X-G-UID`, `X-G-Email`, `X-Integrator-ID`, `X-Region-Code`, `X-Hotline-Callout`) → `sip.extraHeaders`
     / `call(target, { extraHeaders })`.
   - Đọc `uuid`, `recordings_url`, `hotline`, `press` từ tin nhắn SIP (1.x ghi vào localStorage) → `calllog.captureHeaders`;
     đổi host bản ghi âm (`recordHost`) làm ở f-callbox, SDK không còn làm.
   - Webhook `apiHook` (modules) → nghe sự kiện `calllog` / `ended` / `failed` rồi tự gọi.
   - `saveLog` / `enablePouchDbLog` → `storage: { type: 'pouchdb', remote }` (giữ CouchDB) hoặc `{ type: 'firestore' }`, hoặc `null`.
3. **Firestore:** cần Firebase web app config và endpoint backend (vd. m-mobile-service) đổi token Keycloak sang
   Firebase custom token có claim tenant; mẫu rules: `sdk/call/firestore.rules`.
4. **Bỏ CouchDB / mobile.gcalls.co khỏi đường ghi call log:** m-raws-service (COUCHDB_URL / COUCHDB_WAITING), clickToCall và
   logstash vẫn đọc CouchDB – phải chuyển cùng lúc với việc PBX ghi call log thẳng vào MongoDB.
5. Xác nhận "box.gcalls.co" có phải callbox.gcalls.co không (trang sẽ nạp SDK qua CDN).
