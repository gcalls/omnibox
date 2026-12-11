#!/usr/bin/env node
// CHẠY TRÊN LAPTOP (note.md §14b). Gọi lần lượt mọi request trong checklist vào b-filter-service đang chạy ở localhost,
// lưu output từng request + 1 report. Chạy 2 lần với cùng checklist:
//   lần A: b-filter kết nối Mongo production   → --label prod
//   lần B: b-filter kết nối Atlas của integrate → --label integrate
//   node scripts/bfilter-run.mjs bfilter-requests.jsonl --base http://localhost:<port> --label prod [--concurrency 4]
// bfilter-requests.jsonl: mỗi dòng {"id","route","tenant","method","path","query"?,"body"?,"headers"?,"db"?:[…]}
//   id ổn định (vd "<route>#<tenant>#<n>") để so 2 lần; "db" = DB route đụng tới (từ checklist) – route có
//   "customer-service" bị đánh dấu NGOÀI PHẠM VI (vẫn gọi, không tính đạt/không đạt).
// Kết quả: bfilter-runs/<label>/out/<id>.json (status + body đã chuẩn hoá thứ tự khoá) + bfilter-runs/<label>/report.md
// ⚠ out/ chứa dữ liệu khách – KHÔNG commit (đã .gitignore).
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const FILE = argv[0], BASE = (opt("--base", "") || "").replace(/\/$/, ""), LABEL = opt("--label", "");
if (!FILE || !BASE || !LABEL) {
  console.error("Cách dùng: node scripts/bfilter-run.mjs <requests.jsonl> --base http://localhost:<port> --label prod|integrate");
  process.exit(1);
}
const DIR = path.join("bfilter-runs", LABEL), OUT = path.join(DIR, "out");
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const canon = (v) =>
  Array.isArray(v) ? v.map(canon) : v && typeof v === "object"
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]))
    : v;
const safe = (s) => s.replace(/[^\w.@-]+/g, "_").slice(0, 150);

const reqs = [];
for await (const l of readline.createInterface({ input: fs.createReadStream(FILE) })) if (l.trim()) reqs.push(JSON.parse(l));
const t0 = Date.now(), stat = new Map();
let i = 0;
const worker = async () => {
  while (i < reqs.length) {
    const r = reqs[i++];
    const s = stat.get(r.route) ?? stat.set(r.route, { n: 0, codes: {}, ms: 0, out: (r.db || []).includes("customer-service") }).get(r.route);
    const qs = r.query ? "?" + new URLSearchParams(r.query) : "";
    const t = Date.now();
    let rec;
    try {
      const res = await fetch(BASE + r.path + qs, {
        method: r.method || "GET",
        headers: { "content-type": "application/json", ...(r.headers || {}) },
        body: r.body == null ? undefined : JSON.stringify(r.body),
      });
      const text = await res.text();
      let body;
      try { body = canon(JSON.parse(text)); } catch { body = { __text: text }; }
      rec = { status: res.status, body };
    } catch (e) {
      rec = { status: "ERR", error: String(e) };
    }
    s.n++; s.ms += Date.now() - t; s.codes[rec.status] = (s.codes[rec.status] || 0) + 1;
    fs.writeFileSync(path.join(OUT, safe(r.id) + ".json"), JSON.stringify({ req: r, ...rec }, null, 1));
  }
};
await Promise.all(Array.from({ length: Number(opt("--concurrency", "4")) }, worker));
const tenants = new Set(reqs.map((r) => r.tenant));
const md = [
  `# b-filter-service – lần chạy \`${LABEL}\` (${new Date().toISOString()})`,
  ``,
  `base ${BASE} · ${reqs.length} request · ${tenants.size} tổng đài · ${stat.size} route · ${((Date.now() - t0) / 1000).toFixed(0)} s`,
  ``,
  `| Route | Phạm vi | Request | Status | ms TB |`,
  `|---|---|---|---|---|`,
  ...[...stat].sort().map(([k, s]) =>
    `| \`${k}\` | ${s.out ? "ngoài (customer-service)" : "✔"} | ${s.n} | ${Object.entries(s.codes).map(([c, n]) => `${c}×${n}`).join(" ")} | ${Math.round(s.ms / s.n)} |`
  ),
].join("\n");
fs.writeFileSync(path.join(DIR, "report.md"), md + "\n");
console.log(md);
