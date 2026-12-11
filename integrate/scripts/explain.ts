// Kiểm kế hoạch truy vấn (§10.10) – chạy trên Atlas qua task "explain"; báo lỗi (exit 1) khi có COLLSCAN
// hoặc docsExamined / nReturned > 10. Thêm truy vấn mới vào QUERIES khi viết function mới.
//   deno run -A --env-file=.env scripts/explain.ts [--tenant <idTenant>]
import { parseArgs } from "node:util";
import { MongoClient } from "mongodb";
import { shape } from "../src/db/mongo_store.ts";

const { values: a } = parseArgs({ args: Deno.args, options: { tenant: { type: "string" } } });
const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-explain" });
const dbName = Deno.env.get("MONGO_DB") ?? "omnibox";

type Q = { name: string; filter: Record<string, unknown>; sort?: Record<string, 1 | -1> };
const QUERIES = (sample: { key: string; idTeam?: string }): Q[] => [
  { name: "agentGet / roleGet / teamGet", filter: { "_m.kind": "agent", "_m.key": sample.key } },
  { name: "agentList", filter: { "_m.kind": "agent", "_m.isArchived": false }, sort: { "_m.key": 1 } },
  {
    name: "agentList?idTeam",
    filter: { "_m.kind": "agent", "_m.isArchived": false, "v1.idTeam": sample.idTeam ?? "x" },
  },
  { name: "router callcenter", filter: { "_m.kind": "callcenter", "_m.key": "x", "_m.isArchived": false } },
  {
    name: "auth/session user theo email",
    filter: { "_m.kind": "user", "_m.isArchived": false, "v1.email": "x@y.z" },
  },
  { name: "txCollection index", filter: { "_m.kind": "txCollection" } },
  // P3
  {
    name: "connector theo fingerprint (chống trùng)",
    filter: { "_m.kind": "connector", "_m.isArchived": false, "v1.fingerprint": "x" },
  },
  {
    name: "integrator của user (members)",
    filter: {
      "_m.kind": "integrator",
      "_m.isArchived": false,
      "v1.members": sample.key,
      "v1.members.0": { $exists: true },
    },
  },
  { name: "integratorGet / connectorGet", filter: { "_m.kind": "integrator", "_m.key": "x" } },
];

function stages(plan: Record<string, unknown>): string[] {
  const out = [String(plan.stage)];
  for (const k of ["inputStage", "queryPlan"]) {
    if (plan[k]) out.push(...stages(plan[k] as Record<string, unknown>));
  }
  for (const p of (plan.inputStages as Record<string, unknown>[] | undefined) ?? []) out.push(...stages(p));
  return out;
}

let bad = 0;
try {
  const db = client.db(dbName);
  const colls = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).filter((n) =>
    n.endsWith("_config") && n !== "global_config"
  );
  // mặc định: tổng đài có nhiều agent nhất
  let coll = a.tenant ? `${a.tenant}_config` : colls[0];
  if (!a.tenant) {
    let best = -1;
    for (const n of colls) {
      const c = await db.collection(n).countDocuments({ "_m.kind": "agent" });
      if (c > best) [best, coll] = [c, n];
    }
  }
  const c = db.collection(coll);
  const s = await c.findOne({ "_m.kind": "agent", "v1.idTeam": { $exists: true } });
  const out = [
    `## explain trên \`${coll}\``,
    "",
    "| Truy vấn | Stage | docsExamined / nReturned | ms |",
    "|---|---|---|---|",
  ];
  const idx = (await c.indexes()).map((i) => String(i.name));
  out.unshift(
    `index: ${
      ["connector_fingerprint", "integrator_member"].map((n) => `${n} ${idx.includes(n) ? "✔" : "✘"}`).join(
        " · ",
      )
    }`,
    "",
  );
  for (const q of QUERIES({ key: String(s?._m?.key ?? "x"), idTeam: s?.v1?.idTeam })) {
    let cur = c.find(q.filter);
    if (q.sort) cur = cur.sort(q.sort);
    // deno-lint-ignore no-explicit-any
    const ex = (await cur.explain("executionStats")) as any;
    const st = stages(ex.queryPlanner.winningPlan);
    const e = ex.executionStats;
    const ratio = e.nReturned ? e.totalDocsExamined / e.nReturned : e.totalDocsExamined;
    const fail = st.includes("COLLSCAN") || ratio > 10;
    if (fail) bad++;
    out.push(
      `| ${fail ? "✘" : "✔"} ${q.name} \`${JSON.stringify(shape(q.filter))}\` | ${
        st.join(" ← ")
      } | ${e.totalDocsExamined} / ${e.nReturned} | ${e.executionTimeMillis} |`,
    );
  }
  console.log(out.join("\n"));
} finally {
  await client.close();
}
if (bad) {
  console.error(`${bad} truy vấn chưa đạt (COLLSCAN hoặc docsExamined/nReturned > 10)`);
  Deno.exit(1);
}
