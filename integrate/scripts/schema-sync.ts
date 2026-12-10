// Ghi registry semver (src/schema/registry.ts) lên global_config (§10.7):
//   kind dbVersion key "omnibox" · kind schema key "<kind>@<MAJOR>"
//   deno run -A --env-file=.env scripts/schema-sync.ts [--dry-run]
// Chạy lại không đổi gì nếu registry không đổi (upsertByKey → noop).
import { parseArgs } from "node:util";
import { MongoClient } from "mongodb";
import { MongoStore } from "../src/db/mongo_store.ts";
import { upsertByKey } from "../src/db/envelope.ts";
import { configColl, GLOBAL } from "../src/db/naming.ts";
import { DB_VERSION, major, SCHEMAS } from "../src/schema/registry.ts";
import { loadConfig } from "../src/config.ts";

const { values: a } = parseArgs({
  args: Deno.args,
  options: { "dry-run": { type: "boolean", default: false } },
});
const cfg = loadConfig();
const rows = [
  { kind: "dbVersion", key: "omnibox", data: { version: DB_VERSION } },
  ...Object.values(SCHEMAS).map((s) => ({
    kind: "schema",
    key: `${s.kind}@${major(s.version)}`,
    data: { kind: s.kind, version: s.version, jsonSchema: s.jsonSchema, changelog: s.changelog },
  })),
];
if (a["dry-run"]) {
  console.log(
    rows.map((r) => `- ${r.kind} ${r.key} → ${(r.data as { version: string }).version}`).join("\n"),
  );
  Deno.exit(0);
}
const client = new MongoClient(cfg.mongoSrv, { appName: "integrate-schema-sync" });
try {
  const store = new MongoStore(client.db(cfg.mongoDb));
  const ctx = {
    env: cfg.mode,
    commit: "schema-sync",
    by: "system",
    api: "seed:schema-sync",
    origin: "seed" as const,
    historyMax: cfg.historyMax,
  };
  const out: string[] = [];
  for (const r of rows) {
    const res = await upsertByKey(store, ctx, configColl(GLOBAL), GLOBAL, r.kind, r.key, r.data);
    out.push(`- ${r.kind} \`${r.key}\` → ${(r.data as { version: string }).version} (${res.op})`);
  }
  console.log(out.join("\n"));
} finally {
  await client.close();
}
