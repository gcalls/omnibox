// Chuyển dữ liệu 4 DB cũ → database `omnibox` (§10.4).
//   bash 1config/cp.sh local   (MONGO_SRV, MONGO_DB)
//   deno run -A --env-file=.env scripts/migrate.ts --list
//   deno run -A --env-file=.env scripts/migrate.ts --source user-service.agent_ [--tenant <id>] --dry-run
//   deno run -A --env-file=.env scripts/migrate.ts --source user-service.agent_ [--tenant <id>]
// Chạy lại vẫn ra cùng kết quả (noop khi không đổi). In thống kê + checksum để so giữa các lần chạy.
import { parseArgs } from "node:util";
import { MongoClient } from "mongodb";
import { MongoStore } from "../src/db/mongo_store.ts";
import { loadConfig } from "../src/config.ts";
import { mappers, runMigration } from "../src/migrate/run.ts";
import "../src/migrate/mappers.ts";
import "../src/migrate/mappers_p3.ts";

const { values: args } = parseArgs({
  args: Deno.args,
  options: {
    "dry-run": { type: "boolean", default: false },
    list: { type: "boolean" },
    source: { type: "string" },
    tenant: { type: "string" },
  },
});
if (args.list || !args.source) {
  console.log("Mapper đã đăng ký:", [...mappers.keys()].join(", ") || "(chưa có – thêm ở P1+)");
  Deno.exit(args.source ? 1 : 0);
}
const mapper = mappers.get(args.source);
if (!mapper) {
  console.error(`Không có mapper ${args.source}`);
  Deno.exit(1);
}

const cfg = loadConfig();
const client = new MongoClient(cfg.mongoSrv, { appName: "integrate-migrate" });
const legacyDb = args.source.split(".")[0];
const commit = new TextDecoder().decode(
  (await new Deno.Command("git", { args: ["rev-parse", "--short", "HEAD"], stdout: "piped" }).output())
    .stdout,
).trim();
try {
  const stats = await runMigration(
    new MongoStore(client.db(legacyDb)),
    new MongoStore(client.db(cfg.mongoDb)),
    mapper,
    {
      env: cfg.mode,
      commit,
      by: "system",
      api: `migration:${args.source}`,
      origin: "migration",
      historyMax: cfg.historyMax,
    },
    {
      dryRun: !!args["dry-run"],
      tenant: args.tenant,
      limits: { maxDocs: cfg.txMaxDocs, maxBytes: cfg.txMaxBytes },
      db: (name) => new MongoStore(client.db(name)),
    },
  );
  // cổng chất lượng (§10.9): chỉ in số lượng theo lý do; danh sách id bị loại → artifact riêng
  const { rejectedList, ...summary } = stats;
  if (rejectedList.length) {
    await Deno.mkdir("/tmp/private", { recursive: true });
    await Deno.writeTextFile(
      `/tmp/private/rejected-${args.source}.json`,
      JSON.stringify(rejectedList, null, 2),
    );
  }
  console.log(
    JSON.stringify({ dryRun: args["dry-run"], ...summary, rejectedTotal: rejectedList.length }, null, 2),
  );
} finally {
  await client.close();
}
