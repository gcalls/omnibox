// mongosh – CHỈ chạy trên bản Mongo nguồn chạy local (vd. mongod 5.0 trên bản copy backup), vì script GHI DB tạm.
// Dựng DB tạm `omx__<db>` chứa đúng các document cần chuyển sang Atlas cho b-omnibox, kèm đủ index của collection gốc.
//   TENANTS=all | TENANTS_FILE=1config/mongo/tenants.json   [AGENTLOG_DAYS=30 (0 = bỏ agentLogs)] [NOW=now] \
//     mongosh "mongodb://127.0.0.1:27099/?directConnection=true" --quiet --file scripts/mongo-stage.js
// Phạm vi: xem note.md §5 (đã chốt 2026-12-08).
// 2026-12-11: chốt chuyển TOÀN BỘ tổng đài (TENANTS=all = mọi _id trong access-service.callcenter);
// TENANTS_FILE giữ cho cách cũ (26 tổng đài có tích hợp).
const TENANTS_FILE = process.env.TENANTS_FILE;
const T = process.env.TENANTS === 'all'
	? db.getSiblingDB('access-service').getCollection('callcenter').distinct('_id').map(String)
	: TENANTS_FILE ? JSON.parse(fs.readFileSync(TENANTS_FILE, 'utf8')) : (() => { throw new Error('Thiếu TENANTS=all hoặc TENANTS_FILE'); })();
const AGENTLOG_DAYS = Number(process.env.AGENTLOG_DAYS || 30);
const PFX = process.env.STAGE_PREFIX || 'omx__';
const DAY = 86400000;
const inT = { idCallcenter: { $in: T } };

// Mốc "hiện tại" = activity mới nhất trong dữ liệu nguồn (không dùng giờ máy, vì backup có thể cũ)
const cs = db.getSiblingDB('customer-service');
const csNames = new Set(cs.getCollectionNames());
// NOW=now: nguồn là bản dump mới của Mongo cũ (không kèm customer-service) → lấy giờ máy
let NOW = process.env.NOW === 'now' ? Date.now() : 0;
for (const t of NOW ? [] : T) {
	if (!csNames.has(`activity_${t}`)) continue;
	const d = cs.getCollection(`activity_${t}`).find({ createdAt: { $type: 'number' } }, { createdAt: 1 }).sort({ createdAt: -1 }).limit(1).toArray()[0];
	if (d && d.createdAt > NOW) NOW = d.createdAt;
}
print(`Tổng đài: ${T.length} · mốc: ${new Date(NOW).toISOString()} · agentLogs ${AGENTLOG_DAYS} ngày`);

const items = [];
const add = (dbn, coll, filter) => items.push({ db: dbn, coll, filter: filter || {} });
const per = (dbn, pre, fn) => {
	const names = new Set(db.getSiblingDB(dbn).getCollectionNames());
	for (const t of T) if (names.has(pre + t)) add(dbn, pre + t, fn ? fn(t) : {});
};
// Phạm vi refactor integrate.gcalls.co (note.md §10): 4 DB user-service, access-service, third-party-service,
// record-service. BỎ customer-service (thuộc gcallsce) và access-service.flowid (không còn code dùng).
// A – toàn cục, lọc theo tổng đài
add('access-service', 'callcenter', { _id: { $in: T } });
for (const c of ['user', 'confirm', 'reminder']) add('access-service', c, inT);
add('access-service', 'key', { domain: { $in: T } }); // API key m-api: trường `domain` = idCallcenter
add('access-service', 'button', inT); // nút click-to-call
add('access-service', 'endpoint', {}); // giới hạn tốc độ API m-api, dùng chung
for (const c of ['integrator', 'hubspot', 'nhanh', 'vietguy', 'sapo', 'mio', 'nexmo', 'fpt', 'clickToCall']) add('third-party-service', c, inT);
// dùng chung, không có idCallcenter: template (mẫu tích hợp) + endpoint (API của template) → lấy hết
add('third-party-service', 'template', {});
add('third-party-service', 'endpoint', {});
// danh mục hạ tầng dùng chung của b-record-service → lấy hết
add('record-service', 'domain', {});
add('record-service', 'pbx', {});
// B – theo tổng đài, lấy hết
for (const p of ['agent_', 'sipAccount_', 'role_', 'team_']) per('user-service', p);
// C – nặng, lấy một phần
if (AGENTLOG_DAYS > 0) per('user-service', 'agentLogs_', () => ({ createdAt: { $gte: NOW - AGENTLOG_DAYS * DAY } }));
// Không chuyển: customer-service.* , access-service.{flowid,sip_tracking,_probe*,_distributed_job_leases},
// record-service._distributed_job_leases, user-service.{domain,pbx} (bản cũ, không code nào dùng)

for (const dbn of new Set(items.map((i) => i.db))) db.getSiblingDB(PFX + dbn).dropDatabase();

const manifest = [];
let data = 0, idxSize = 0;
for (const it of items) {
	const src = db.getSiblingDB(it.db).getCollection(it.coll);
	const dst = db.getSiblingDB(PFX + it.db);
	dst.createCollection(it.coll);
	const idx = src.getIndexes().filter((i) => i.name !== '_id_').map((i) => {
		const o = Object.assign({}, i);
		delete o.v; delete o.ns; delete o.background;
		return o;
	});
	if (idx.length) dst.runCommand({ createIndexes: it.coll, indexes: idx });
	src.aggregate([{ $match: it.filter }, { $merge: { into: { db: PFX + it.db, coll: it.coll }, on: '_id', whenMatched: 'replace', whenNotMatched: 'insert' } }], { allowDiskUse: true });
	const s = dst.getCollection(it.coll).stats();
	data += s.size; idxSize += s.totalIndexSize;
	manifest.push({ db: it.db, coll: it.coll, count: s.count, indexes: idx.length + 1 });
}
if (process.env.MANIFEST_FILE) fs.writeFileSync(process.env.MANIFEST_FILE, JSON.stringify(manifest));
print(`${manifest.length} collection · ${manifest.reduce((a, m) => a + m.count, 0)} document · data ${(data / 1048576).toFixed(1)} MB · index ${(idxSize / 1048576).toFixed(1)} MB`);
