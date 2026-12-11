#!/usr/bin/env node
// CHẠY TRÊN LAPTOP – tiêu chí nghiệm thu §10.15: cùng input, b-filter-service (localhost, KHÔNG sửa code, đọc Mongo
// production) và integrate.gcalls.co phải trả response giống hệt, cho mọi tổng đài.
//   node scripts/compare-bfilter.mjs requests.jsonl [--a http://localhost:3000] [--b https://integrate.gcalls.co/bfilter]
//                                    [--key <khoá nội bộ integrate>] [--out compare-out] [--concurrency 4]
// requests.jsonl: mỗi dòng {"tenant","method","path","query"?,"body"?,"headers"?} (sinh từ kiểm kê route, §10.15 bước 2).
// So sánh: status + JSON sâu, bỏ qua thứ tự khoá object; thứ tự mảng GIỮ (b-filter có sort) – đổi bằng --unordered.
// Kết quả: <out>/summary.md (chỉ số đếm theo route / tổng đài) + <out>/diff/*.json (response thật – KHÔNG commit, chứa dữ liệu khách).
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf(k);
  return i >= 0 ? argv[i + 1] : d;
};
const FILE = argv[0];
if (!FILE || FILE.startsWith("--")) {
  console.error("Cách dùng: node scripts/compare-bfilter.mjs requests.jsonl [--a …] [--b …] [--key …]");
  process.exit(1);
}
const A = opt("--a", "http://localhost:3000").replace(/\/$/, "");
const B = opt("--b", "https://integrate.gcalls.co/bfilter").replace(/\/$/, "");
const KEY = opt("--key", process.env.INTEGRATE_INTERNAL_KEY || "");
const OUT = opt("--out", "compare-out");
const CONC = Number(opt("--concurrency", "4"));
const UNORDERED = argv.includes("--unordered");
fs.mkdirSync(path.join(OUT, "diff"), { recursive: true });

const canon = (v) => {
  if (Array.isArray(v)) {
    const xs = v.map(canon);
    return UNORDERED ? xs.map((x) => JSON.stringify(x)).sort().map((x) => JSON.parse(x)) : xs;
  }
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])]));
  return v;
};
// đường dẫn khác nhau đầu tiên – để đọc diff nhanh
const firstDiff = (a, b, p = "$") => {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) {
    if (Array.isArray(a) && a.length !== b.length) return `${p}.length ${a.length} ≠ ${b.length}`;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const d = firstDiff(a[k], b[k], `${p}.${k}`);
      if (d) return d;
    }
  }
  return `${p}`;
};
const call = async (base, r, extra) => {
  const qs = r.query ? "?" + new URLSearchParams(r.query).toString() : "";
  const res = await fetch(base + r.path + qs, {
    method: r.method || "GET",
    headers: { "content-type": "application/json", ...(r.headers || {}), ...extra },
    body: r.body == null ? undefined : JSON.stringify(r.body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { __text: text };
  }
  return { status: res.status, body: canon(json) };
};

const reqs = [];
for await (const line of readline.createInterface({ input: fs.createReadStream(FILE) })) {
  if (line.trim()) reqs.push(JSON.parse(line));
}
const stat = new Map(); // route → {ok, diff, err, tenants:Set}
const routeOf = (r) => `${r.method || "GET"} ${r.route || r.path.replace(/\/[0-9a-f]{24}|\/[A-Za-z0-9_@-]{9,}(?=\/|$)/g, "/:id")}`;
let i = 0, n = 0;
const worker = async () => {
  while (i < reqs.length) {
    const r = reqs[i++], k = routeOf(r);
    const s = stat.get(k) ?? stat.set(k, { ok: 0, diff: 0, err: 0, bad: new Set() }).get(k);
    try {
      const [a, b] = await Promise.all([call(A, r, {}), call(B, r, KEY ? { "x-internal-key": KEY } : {})]);
      const d = a.status !== b.status ? `status ${a.status} ≠ ${b.status}` : firstDiff(a.body, b.body);
      if (!d) s.ok++;
      else {
        s.diff++;
        s.bad.add(r.tenant);
        fs.writeFileSync(path.join(OUT, "diff", `${String(++n).padStart(5, "0")}.json`), JSON.stringify({ req: r, where: d, a, b }, null, 1));
      }
    } catch (e) {
      s.err++;
      s.bad.add(r.tenant);
      fs.writeFileSync(path.join(OUT, "diff", `${String(++n).padStart(5, "0")}.json`), JSON.stringify({ req: r, error: String(e) }));
    }
  }
};
await Promise.all(Array.from({ length: CONC }, worker));

const tenants = new Set(reqs.map((r) => r.tenant));
const rows = [...stat].sort().map(([k, s]) => `| ${s.diff + s.err ? "✘" : "✔"} \`${k}\` | ${s.ok} | ${s.diff} | ${s.err} | ${s.bad.size} |`);
const total = [...stat.values()].reduce((a, s) => ({ ok: a.ok + s.ok, bad: a.bad + s.diff + s.err }), { ok: 0, bad: 0 });
const md = [
  `# So sánh b-filter-service ↔ integrate (${new Date().toISOString()})`,
  ``,
  `A = ${A} · B = ${B} · ${reqs.length} request · ${tenants.size} tổng đài · ${total.bad ? "✘ CHƯA ĐẠT" : "✔ ĐẠT"} (${total.ok} khớp, ${total.bad} lệch/lỗi)`,
  ``,
  `| | Route | Khớp | Lệch | Lỗi | Tổng đài lệch |`,
  `|---|---|---|---|---|---|`,
  ...rows,
].join("\n");
fs.writeFileSync(path.join(OUT, "summary.md"), md + "\n");
console.log(md);
process.exit(total.bad ? 2 : 0);
