// Đọc schema Mongo (CHỈ ĐỌC, không in giá trị nhạy cảm) – chạy trên GitHub Actions (task = inspect) vì máy local
// không vào được Atlas. In markdown: số doc, trường (đường dẫn) → kiểu, % có mặt; trường ít giá trị (≤ 12) và
// không nhạy cảm thì in phân bố giá trị; index.
//   deno run -A --env-file=.env scripts/inspect.ts --db user-service --prefix agent_ [--sample 2000]
//   deno run -A --env-file=.env scripts/inspect.ts --db omnibox --suffix _config --kind agent --example
//     (--example: in 1 document mẫu, mọi giá trị thay bằng kiểu – trừ trường liệt kê giá trị an toàn)
import { parseArgs } from "node:util";
import { MongoClient } from "mongodb";

const { values: a } = parseArgs({
  args: Deno.args,
  options: {
    db: { type: "string" },
    prefix: { type: "string", default: "" },
    suffix: { type: "string", default: "" },
    kind: { type: "string" },
    example: { type: "boolean", default: false },
    sample: { type: "string", default: "5000" },
  },
});
if (!a.db) throw new Error("--db bắt buộc");
import { SECRET_VALUE, SENSITIVE, SENSITIVE_BRANCH } from "./inspect_rules.ts";
const MAX_ENUM = 12;

type Stat = { n: number; types: Map<string, number>; values: Map<string, number>; tooMany: boolean };
const stats = new Map<string, Stat>();
let total = 0;

const typeOf = (v: unknown) =>
  v === null
    ? "null"
    : Array.isArray(v)
    ? "array"
    : v instanceof Date
    ? "date"
    : typeof v === "object" && (v as { _bsontype?: string })._bsontype
    ? (v as { _bsontype: string })._bsontype
    : typeof v;

function walk(o: Record<string, unknown>, prefix: string, depth: number) {
  for (const [k, v] of Object.entries(o)) {
    const p = prefix ? `${prefix}.${k}` : k;
    let s = stats.get(p);
    if (!s) stats.set(p, s = { n: 0, types: new Map(), values: new Map(), tooMany: false });
    s.n++;
    const t = typeOf(v);
    s.types.set(t, (s.types.get(t) ?? 0) + 1);
    const hidden = SENSITIVE.test(k) || SENSITIVE_BRANCH.test(p) ||
      (t === "string" && SECRET_VALUE.test(String(v)));
    if (hidden) s.tooMany = true;
    if (!s.tooMany && !hidden && ["string", "number", "boolean", "null"].includes(t)) {
      const key = JSON.stringify(v);
      s.values.set(key, (s.values.get(key) ?? 0) + 1);
      if (s.values.size > MAX_ENUM) s.tooMany = true;
    } else if (!["string", "number", "boolean", "null"].includes(t) || hidden) s.tooMany = true;
    if (t === "object" && depth < 3) walk(v as Record<string, unknown>, p, depth + 1);
    if (t === "array" && (v as unknown[]).length && typeOf((v as unknown[])[0]) === "object" && depth < 3) {
      walk((v as Record<string, unknown>[])[0], `${p}[]`, depth + 1);
    }
  }
}

/** thay giá trị bằng kiểu; giữ giá trị các trường an toàn đã liệt kê ở bảng (≤ 12 giá trị) */
function mask(v: unknown, path = ""): unknown {
  const t = typeOf(v);
  if (t === "array") {
    const arr = v as unknown[];
    return arr.length
      ? [mask(arr[0], `${path}[]`), ...(arr.length > 1 ? [`… ${arr.length} phần tử`] : [])]
      : [];
  }
  if (t === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      o[k] = mask(x, path ? `${path}.${k}` : k);
    }
    return o;
  }
  const s = stats.get(path);
  if (s && !s.tooMany && s.values.size <= MAX_ENUM) return v;
  return `<${t}>`;
}

const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-inspect" });
try {
  const db = client.db(a.db);
  const colls = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
    .filter((n) => n.startsWith(a.prefix!) && n.endsWith(a.suffix!)).sort();
  const filter = a.kind ? { "_m.kind": a.kind } : {};
  let example: Record<string, unknown> | undefined;
  const out: string[] = [
    `## ${a.db}.${a.prefix}*${a.suffix}${
      a.kind ? ` · _m.kind = ${a.kind}` : ""
    } – ${colls.length} collection`,
    "",
  ];
  const counts: [string, number][] = [];
  const indexes = new Map<string, number>();
  for (const name of colls) {
    const c = db.collection(name);
    counts.push([name, a.kind ? await c.countDocuments(filter) : await c.estimatedDocumentCount()]);
    for (const ix of await c.indexes()) {
      const k = JSON.stringify(ix.key) + (ix.unique ? " unique" : "");
      indexes.set(k, (indexes.get(k) ?? 0) + 1);
    }
    for await (const d of c.find(filter).limit(Number(a.sample))) {
      total++;
      if (a.example && !example && (d as Record<string, unknown>)._h) example = d as Record<string, unknown>;
      walk(d as Record<string, unknown>, "", 0);
    }
  }
  const sum = counts.reduce((s, [, n]) => s + n, 0);
  out.push(
    `Tổng ${sum} doc (đọc ${total} doc mẫu). Collection lớn nhất: ` +
      counts.sort((x, y) => y[1] - x[1]).slice(0, 5).map(([n, c]) => `\`${n}\` ${c}`).join(", "),
    "",
  );
  out.push("| Trường | Kiểu | Có mặt | Giá trị (≤ 12, trường không nhạy cảm) |", "|---|---|---|---|");
  for (const [p, s] of [...stats.entries()].sort(([x], [y]) => x.localeCompare(y))) {
    const types = [...s.types.entries()].map(([t, n]) => (s.types.size > 1 ? `${t} ${n}` : t)).join(", ");
    const vals = s.tooMany
      ? ""
      : [...s.values.entries()].sort((x, y) => y[1] - x[1]).map(([v, n]) => `${v}×${n}`).join(", ");
    out.push(`| \`${p}\` | ${types} | ${Math.round((s.n / total) * 100)}% | ${vals} |`);
  }
  out.push("", "Index (số collection có):", ...[...indexes.entries()].map(([k, n]) => `- \`${k}\` × ${n}`));
  if (example) {
    out.push(
      "",
      "Document mẫu (giá trị đã thay bằng kiểu):",
      "```json",
      JSON.stringify(mask(example), null, 2),
      "```",
    );
  }
  console.log(out.join("\n"));
} finally {
  await client.close();
}
