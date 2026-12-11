import { strictEqual as is } from "node:assert";
import { MemoryStore } from "../db/store.ts";
import type { WriteCtx } from "../db/envelope.ts";
import { type Mapper, runMigration } from "./run.ts";

let clock = Date.UTC(2026, 11, 10);
const ctx: WriteCtx = {
  env: "test",
  commit: "abc",
  by: "system",
  api: "migration:test",
  origin: "migration",
  historyMax: 50,
  now: () => clock++,
};
const limits = { maxDocs: 1000, maxBytes: 1e9 };

const mapper: Mapper = {
  source: "user-service.agent_",
  collections: (s) => s.listCollections().then((l) => l.filter((n) => n.startsWith("agent_"))),
  map: (d, coll) => {
    const tenant = coll.slice("agent_".length);
    if (d.skip) return [];
    return [
      {
        type: "config",
        tenant,
        kind: "team",
        key: String(d._id),
        _id: String(d._id),
        data: { name: d.name },
      },
      {
        type: "tx",
        tenant,
        kind: "agentLog",
        _id: `seed-${d._id}`,
        at: Date.UTC(2026, 5, 1),
        data: { idAgent: String(d._id), status: "online", device: "web", note: null },
      },
    ];
  },
};

Deno.test("runMigration: dry-run không ghi, chạy 2 lần cùng checksum và lần 2 toàn noop", async () => {
  const legacy = new MemoryStore(), target = new MemoryStore();
  await legacy.coll("agent_t1").insertMany([{ _id: "a1", name: "A" }, { _id: "a2", name: "B" }, {
    _id: "x",
    skip: 1,
  }]);
  await legacy.coll("agent_t2").insertOne({ _id: "b1", name: "C" });

  const dry = await runMigration(legacy, target, mapper, ctx, { dryRun: true, limits });
  is(dry.read, 4);
  is(dry.skipped, 1);
  is((await target.listCollections()).length, 0);

  const r1 = await runMigration(legacy, target, mapper, ctx, { dryRun: false, limits });
  is(r1.create, 3);
  is(r1.txInserted, 3);
  is(r1.checksum, dry.checksum);
  const r2 = await runMigration(legacy, target, mapper, ctx, { dryRun: false, limits });
  is(r2.noop, 3);
  is(r2.create, 0);
  is(r2.txInserted, 0);
  is(r2.checksum, r1.checksum);
  is(await target.coll("t1_config").count({ "_m.kind": "team" }), 2);
  is(await target.coll("t1_config").count({ "_m.kind": "migration" }), 2);

  const only = await runMigration(legacy, target, mapper, ctx, { dryRun: true, tenant: "t2", limits });
  is(Object.keys(only.byTenant).join(), "t2");
});

Deno.test("cổng chất lượng: doc sai schema bị loại kèm lý do, phần còn lại vẫn ghi; replace bỏ trường cũ", async () => {
  const legacy = new MemoryStore(), target = new MemoryStore();
  await legacy.coll("agent_t1").insertMany([{ _id: "ok", name: "A" }, { _id: "bad", name: 42 }, {
    _id: "x",
    nameless: 1,
  }]);
  const m: Mapper = {
    source: "test.team",
    collections: () => Promise.resolve(["agent_t1"]),
    map: (d) => [{
      type: "config",
      tenant: "t1",
      kind: "team",
      key: String(d._id),
      _id: String(d._id),
      data: Object.fromEntries(Object.entries(d).filter(([k]) => k !== "_id")),
      legacy: { db: "test", collection: "agent_t1", _id: String(d._id) },
    }],
  };
  const r = await runMigration(legacy, target, m, ctx, { dryRun: false, limits });
  is(r.create, 1);
  is(r.rejectedList.length, 2);
  is(r.rejected["team: v1.name: cần string, nhận number"], 1);
  is(r.rejected["team: v1.name: bắt buộc"], 1);
  // replace: trường bị bỏ khỏi nguồn thì bỏ khỏi đích
  await target.coll("t1_config").replaceOne({ _id: "ok" }, {
    ...(await target.coll("t1_config").findOne({ _id: "ok" }))!,
    v1: { name: "A", stale: true },
  });
  const again = await runMigration(legacy, target, m, ctx, { dryRun: false, limits });
  is(again.update, 1);
  is((await target.coll("t1_config").findOne({ _id: "ok" }))!.v1.stale, undefined);
});
