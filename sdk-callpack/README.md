# sdk-callpack – `@gcalls/web-sdk`

SDK gọi điện qua trình duyệt (JsSIP / WebRTC) của Gcalls. Từ **2.0.0**, phần ghi call log là **storage adapter
plug and play**: Firestore, CouchDB hoặc không ghi gì. Lõi SDK không còn phụ thuộc PouchDB/CouchDB, và `register()`
không còn bắt buộc `databaseConfigurations`.

## Dùng qua CDN – `https://sdk.gcalls.co/callpack/`

| File | Biến toàn cục | Nội dung |
| --- | --- | --- |
| `jssip.js` | `Calllog` | JsSIP + lõi SDK (không có storage) |
| `firestore.js` | `CallpackFirestore`, `Calllog.storages.firestore` | adapter Firestore (đã gồm Firebase SDK) |
| `couchdb.js` | `CallpackCouchDB`, `Calllog.storages.couchdb` | adapter PouchDB → CouchDB (hành vi 1.x) |

Chỉ nạp file storage cần dùng, **sau** `jssip.js`:

```html
<script src="https://sdk.gcalls.co/callpack/jssip.js"></script>
<script src="https://sdk.gcalls.co/callpack/firestore.js"></script> <!-- tuỳ chọn -->
<script>
  const calllog = new Calllog({
    configuration: { sockets: ['wss://…:7444'], proxy: '…', sip: '101', password: '…' },
    mediaConstraints: { audio: true, video: false },
    eventHandlers: { /* … */ },
    // bỏ dòng này = không ghi log
    storage: Calllog.storages.firestore({
      firebaseConfig: { apiKey: '…', authDomain: '…', projectId: '…', appId: '…' },
      collection: `callcenters/${idCallcenter}/calllogs`,
      getCustomToken: () => fetch('/firebase-token').then((r) => r.text()), // backend đổi token Keycloak
    }),
  });
  calllog.register();
</script>
```

Build: `npm run build:cdn` → `dist/callpack/{jssip,firestore,couchdb}.js`. Upload nguyên thư mục lên
`sdk.gcalls.co/callpack/`. Nên giữ thêm bản theo phiên bản (vd. `callpack/2.0.0/`) để có thể quay lại bản cũ.
Bản không kèm phiên bản thì đặt `Cache-Control` ngắn, vì callbox sẽ nhận SDK mới mà không cần deploy lại.

Dung lượng (minify, gzip): `jssip.js` ~59 KB, `firestore.js` ~200 KB, `couchdb.js` ~54 KB.

## Dùng qua npm

```js
import Calllog from '@gcalls/web-sdk';
import createFirestoreStorage from '@gcalls/web-sdk/build/storage/firestore'; // cần cài firebase
// import createCouchDBStorage from '@gcalls/web-sdk/build/storage/couchdb'; // cần pouchdb + pouchdb-find

const calllog = new Calllog({ /* … */, storage: createFirestoreStorage({ firebaseConfig, collection }) });
```

`firebase`, `pouchdb`, `pouchdb-find` là peer dependency **tuỳ chọn**: chỉ cài thư viện của adapter mình dùng.

## API storage

- Option `storage` hoặc `calllog.setStorage(adapter | null)`; `calllog.getStorage()`.
- `calllog.insertCalllog(data?)`: ghi qua adapter. Không có storage thì trả về `null`, không báo lỗi.
- `calllog.getCalllogById(id)`, `calllog.getCalllogsByIndex(selector)`: selector kiểu Mango
  (`{ direction: 'outgoing', duration: { $gte: 10 } }`; adapter Firestore hỗ trợ `$eq $ne $gt $gte $lt $lte $in $nin`).
- Adapter tự viết: object có `connect()`, `insertCalllog(data)` (bắt buộc) và `getCalllog`, `getCalllogs`,
  `getCalllogsByIndex`, `createIndex` (tuỳ chọn). Xem `src/storage/index.js`.
- `connect()` chạy nền trong `register()`. Storage lỗi **không** chặn đăng ký SIP.

Firestore: id tài liệu = `_id` của call log (ký tự `/` đổi thành `_`); trường `undefined` bị bỏ qua. Mẫu Security
Rules cho từng callcenter: `firestore.rules`.

## Chuyển từ 1.x

- `databaseConfigurations` vẫn được nhận (deprecated): nếu chưa có `storage` **và** đã nạp adapter couchdb
  (`couchdb.js` qua CDN, hoặc gán `Calllog.storages.couchdb = createCouchDBStorage`) thì SDK dùng nó như 1.x.
  Không có adapter → không ghi log, có cảnh báo khi bật debug.
- Bản CDN cũ `gcallsSdk.js` (biến `Calllog`, gồm cả PouchDB) = `jssip.js` + `couchdb.js`.

## Phát triển

```bash
npm install
npm test            # mocha
npm run build       # babel → build/ (npm)
npm run build:cdn   # webpack → dist/callpack/ (CDN)
```

Cấu hình test tích hợp (SIP, CouchDB thật) nằm trong `.env`. Xem `.env.example` và `docs/SECRETS.md`.
