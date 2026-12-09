// mongosh – CHỈ chạy trên bản Mongo nguồn chạy local (vd. mongod 5.0 trên bản copy backup), vì script GHI DB tạm.
// Dựng DB tạm `omx__<db>` chứa đúng các document cần chuyển sang Atlas cho b-omnibox, kèm đủ index của collection gốc.
//   TENANTS_FILE=1config/mongo/tenants.json [CONTACT_DAYS=365] [AGENTLOG_DAYS=30] \
//     mongosh "mongodb://127.0.0.1:27099/?directConnection=true" --quiet --file scripts/mongo-stage.js
// Phạm vi: xem note.md §5 (đã chốt 2026-12-08).
const TENANTS_FILE = process.env.TENANTS_FILE;
if (!TENANTS_FILE) throw new Error('Thiếu TENANTS_FILE');
const T = JSON.parse(fs.readFileSync(TENANTS_FILE, 'utf8')); // idCallcenter của các tổng đài có tích hợp
const CONTACT_DAYS = Number(process.env.CONTACT_DAYS || 365);
const AGENTLOG_DAYS = Number(process.env.AGENTLOG_DAYS || 30);
const PFX = process.env.STAGE_PREFIX || 'omx__';
const DAY = 86400000;
const inT = { idCallcenter: { $in: T } };

// Mốc "hiện tại" = activity mới nhất trong dữ liệu nguồn (không dùng giờ máy, vì backup có thể cũ)
const cs = db.getSiblingDB('customer-service');
const csNames = new Set(cs.getCollectionNames());
let NOW = 0;
for (const t of T) {
	if (!csNames.has(`activity_${t}`)) continue;
	const d = cs.getCollection(`activity_${t}`).find({ createdAt: { $type: 'number' } }, { createdAt: 1 }).sort({ createdAt: -1 }).limit(1).toArray()[0];
	if (d && d.createdAt > NOW) NOW = d.createdAt;
}
print(`Tổng đài: ${T.length} · mốc: ${new Date(NOW).toISOString()} · contact ${CONTACT_DAYS} ngày · agentLogs ${AGENTLOG_DAYS} ngày`);

const items = [];
const add = (dbn, coll, filter) => items.push({ db: dbn, coll, filter: filter || {} });
const per = (dbn, pre, fn) => {
	const names = new Set(db.getSiblingDB(dbn).getCollectionNames());
	for (const t of T) if (names.has(pre + t)) add(dbn, pre + t, fn ? fn(t) : {});
};
// A – toàn cục, lọc theo tổng đài
add('access-service', 'callcenter', { _id: { $in: T } });
for (const c of ['user', 'confirm', 'flowid', 'reminder']) add('access-service', c, inT);
for (const c of ['integrator', 'template', 'hubspot', 'nhanh', 'vietguy', 'sapo', 'mio', 'nexmo', 'fpt']) add('third-party-service', c, inT);
add('third-party-service', 'endpoint', {}); // endpoint dùng chung theo integrator, không có idCallcenter
// B – theo tổng đài, lấy hết
for (const p of ['agent_', 'sipAccount_', 'role_', 'team_']) per('user-service', p);
for (const p of ['template_', 'contactField_', 'groupField_', 'contactGroup_', 'agentGroup_', 'activityTag_']) per('customer-service', p);
// C – nặng, lấy một phần
per('user-service', 'agentLogs_', () => ({ createdAt: { $gte: NOW - AGENTLOG_DAYS * DAY } }));
const contactIds = {};
for (const t of T) {
	if (!csNames.has(`contact_${t}`) || !csNames.has(`activity_${t}`)) continue;
	contactIds[t] = cs.getCollection(`activity_${t}`).distinct('idContact', { createdAt: { $gte: NOW - CONTACT_DAYS * DAY }, idContact: { $type: 'string', $ne: '' } });
}
per('customer-service', 'contact_', (t) => ({ _id: { $in: contactIds[t] || [] } }));
per('customer-service', 'contactAndGroup_', (t) => ({ idContact: { $in: contactIds[t] || [] } }));
// Không chuyển: activity_* (lịch sử cuộc gọi → integrator GCALLS), record-service, access-service.{endpoint,key,button}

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
