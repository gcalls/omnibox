// mongosh – đối chiếu Atlas với manifest do mongo-stage.js sinh: số document + số index từng collection, tổng dung lượng.
//   MANIFEST_FILE=… mongosh "$MONGO_SRV" --quiet --file scripts/mongo-verify.js
const M = JSON.parse(fs.readFileSync(process.env.MANIFEST_FILE, 'utf8'));
let bad = 0;
for (const m of M) {
	const c = db.getSiblingDB(m.db).getCollection(m.coll);
	const n = c.countDocuments({});
	const ix = c.getIndexes().length;
	if (n !== m.count || ix !== m.indexes) { bad++; print(`✗ ${m.db}.${m.coll}: docs ${n}/${m.count}, index ${ix}/${m.indexes}`); }
}
let data = 0, idx = 0, coll = 0;
for (const d of [...new Set(M.map((m) => m.db))]) {
	const s = db.getSiblingDB(d).stats();
	const ds = Number(s.dataSize), is = Number(s.indexSize), n = Number(s.collections); // dbStats có thể trả Long
	data += ds; idx += is; coll += n;
	print(`${d}: ${n} collection · data ${(ds / 1048576).toFixed(1)} MB · index ${(is / 1048576).toFixed(1)} MB`);
}
print(`${bad ? '✗' : '✓'} ${M.length - bad}/${M.length} collection khớp · tổng ${coll} collection · ${((data + idx) / 1048576).toFixed(1)} MB (data+index) / 512 MB`);
if (bad) quit(1);
