// Liệt kê schema Mongo (CHỈ ĐỌC): database → collection → số document, index, trường (kiểu + % có mặt).
// Không in giá trị. Dùng: MONGO_SRV=... node scripts/mongo-schema.js > mongo-schema.md
const { MongoClient } = require('mongodb');

const SAMPLE = Number(process.env.SAMPLE || 200);
const MAX_DEPTH = Number(process.env.MAX_DEPTH || 3);
const SKIP_DB = new Set(['admin', 'local', 'config']);

function typeOf(v) {
	if (v === null) return 'null';
	if (Array.isArray(v)) return 'array';
	if (v instanceof Date) return 'date';
	if (v && v._bsontype) return v._bsontype; // ObjectId, Decimal128, …
	return typeof v;
}

function walk(doc, prefix, depth, acc) {
	for (const [k, v] of Object.entries(doc || {})) {
		const key = prefix ? `${prefix}.${k}` : k;
		const t = typeOf(v);
		const e = acc.get(key) || { n: 0, types: new Set() };
		e.n++; e.types.add(t); acc.set(key, e);
		if (depth < MAX_DEPTH) {
			if (t === 'object') walk(v, key, depth + 1, acc);
			else if (t === 'array' && v.length && typeOf(v[0]) === 'object') walk(v[0], `${key}[]`, depth + 1, acc);
		}
	}
}

(async () => {
	const uri = process.env.MONGO_SRV;
	if (!uri) { console.error('Thiếu MONGO_SRV'); process.exit(2); }
	const client = new MongoClient(uri, { serverSelectionTimeoutMS: 20000, readPreference: 'secondaryPreferred' });
	await client.connect();
	const out = [`# Mongo schema (mẫu ${SAMPLE} document/collection, độ sâu ${MAX_DEPTH}) – ${new Date().toISOString()}`, ''];
	const { databases } = await client.db().admin().listDatabases({ nameOnly: true });
	for (const { name } of databases) {
		if (SKIP_DB.has(name)) continue;
		const db = client.db(name);
		const cols = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).sort();
		out.push(`## ${name} (${cols.length} collection)`, '');
		for (const c of cols) {
			const col = db.collection(c);
			let count = '?';
			try { count = await col.estimatedDocumentCount(); } catch (e) { /* view */ }
			let idx = [];
			try { idx = (await col.indexes()).map((i) => Object.keys(i.key).join('+') + (i.unique ? '!' : '')); } catch (e) { /* view */ }
			const acc = new Map();
			let n = 0;
			try {
				for await (const d of col.aggregate([{ $sample: { size: SAMPLE } }])) { walk(d, '', 1, acc); n++; }
			} catch (e) { out.push(`- ⚠ ${c}: ${e.message}`); }
			out.push(`### ${name}.${c} – ${count} doc · index: ${idx.join(', ') || '—'}`, '', '| trường | kiểu | có mặt |', '|---|---|---|');
			for (const [k, e] of [...acc.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
				out.push(`| \`${k}\` | ${[...e.types].join(' / ')} | ${n ? Math.round((e.n / n) * 100) : 0}% |`);
			}
			out.push('');
		}
	}
	console.log(out.join('\n'));
	await client.close();
})().catch((e) => { console.error('Lỗi:', e.message); process.exit(1); });
