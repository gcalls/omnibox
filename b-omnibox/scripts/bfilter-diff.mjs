#!/usr/bin/env node
// So 2 lần chạy của bfilter-run.mjs (note.md §14b): node scripts/bfilter-diff.mjs [prod] [integrate]
// Đạt khi mọi request TRONG PHẠM VI (không đụng customer-service) có status + body giống hệt.
// Ghi bfilter-runs/diff-report.md (chỉ số đếm + đường dẫn khác đầu tiên, không in giá trị).
import fs from "node:fs";
import path from "node:path";

const [A = "prod", B = "integrate"] = process.argv.slice(2);
const dir = (l) => path.join("bfilter-runs", l, "out");
const first = (a, b, p = "$") => {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b)) {
    if (Array.isArray(a) && a.length !== b.length) return `${p}.length ${a.length}≠${b.length}`;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = first(a[k], b[k], `${p}.${k}`); if (d) return d; }
  }
  return p;
};
const stat = new Map();
for (const f of fs.readdirSync(dir(A))) {
  const a = JSON.parse(fs.readFileSync(path.join(dir(A), f)));
  const fb = path.join(dir(B), f);
  const b = fs.existsSync(fb) ? JSON.parse(fs.readFileSync(fb)) : null;
  const out = (a.req.db || []).includes("customer-service");
  const s = stat.get(a.req.route) ?? stat.set(a.req.route, { out, ok: 0, bad: 0, where: new Map(), tenants: new Set() }).get(a.req.route);
  const d = !b ? "thiếu ở " + B : a.status !== b.status ? `status ${a.status}≠${b.status}` : first(a.body, b.body);
  if (!d) s.ok++;
  else { s.bad++; s.tenants.add(a.req.tenant); s.where.set(d.replace(/\.\d+(?=\.|$)/g, ".[i]"), (s.where.get(d) || 0) + 1); }
}
const inScope = [...stat.values()].filter((s) => !s.out);
const bad = inScope.reduce((n, s) => n + s.bad, 0);
const md = [
  `# So sánh \`${A}\` ↔ \`${B}\` (${new Date().toISOString()}) – ${bad ? `✘ CHƯA ĐẠT (${bad} request lệch)` : "✔ ĐẠT"}`,
  ``,
  `| | Route | Khớp | Lệch | Tổng đài lệch | Chỗ lệch hay gặp |`,
  `|---|---|---|---|---|---|`,
  ...[...stat].sort().map(([k, s]) =>
    `| ${s.out ? "–" : s.bad ? "✘" : "✔"} | \`${k}\`${s.out ? " (ngoài phạm vi)" : ""} | ${s.ok} | ${s.bad} | ${s.tenants.size} | ${
      [...s.where].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([w, n]) => `${w} ×${n}`).join("; ")
    } |`
  ),
].join("\n");
fs.writeFileSync(path.join("bfilter-runs", "diff-report.md"), md + "\n");
console.log(md);
process.exit(bad ? 2 : 0);
