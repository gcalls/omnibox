import { deepStrictEqual as eq, ok, rejects, strictEqual as is } from "node:assert";
import { MemoryStore } from "./store.ts";
import { configColl, parseColl, timeNumber } from "./naming.ts";
import { appendTx, archiveByKey, getConfig, upsertByKey, type WriteCtx } from "./envelope.ts";
import { safeEqual, Secrets } from "../crypto.ts";
import { TtlCache } from "../cache.ts";

let clock = Date.UTC(2026, 11, 10);
const ctx: WriteCtx = {
  env: "test",
  commit: "abc",
  by: "system",
  api: "test",
  origin: "seed",
  historyMax: 4,
  now: () => clock++,
};

Deno.test("timeNumber theo UTC, trước 2026 → 000000000", () => {
  is(timeNumber(Date.UTC(2026, 0, 2)), "000086400");
  is(timeNumber(Date.UTC(2025, 5, 1)), "000000000");
  eq(parseColl("t0_tzZm7F_config"), { tenant: "t0_tzZm7F", suffix: "config" });
  eq(parseColl("r1Tlh85p@_000086400"), { tenant: "r1Tlh85p@", suffix: "000086400" });
  eq(parseColl("bL-I_ujsf_calls"), { tenant: "bL-I_ujsf", suffix: "calls" });
  is(parseColl("agent_rTGkDjoLU"), null);
  is(parseColl("a.b_config"), null);
});

Deno.test("upsertByKey: create → noop → update → archive; _h giữ mục tạo", async () => {
  const s = new MemoryStore();
  const c = configColl("t1");
  const r1 = await upsertByKey(s, ctx, c, "t1", "team", "a1", { name: "A" }, {
    _id: "legacy1",
    createdAt: 1000,
  });
  is(r1.op, "create");
  is(r1.doc._id, "legacy1");
  is(r1.doc._m.createdAt, 1000);
  is(r1.doc._m.schema, "1.0.0");
  ok(r1.doc._m.bucket >= 0 && r1.doc._m.bucket < 1024);
  is((await upsertByKey(s, ctx, c, "t1", "team", "a1", { name: "A" })).op, "noop");
  await rejects(() => upsertByKey(s, ctx, c, "t1", "team", "a1", { foo: 1 }), /trường lạ/);
  await rejects(() => upsertByKey(s, ctx, c, "t1", "nokind", "x", {}), /chưa có trong/);
  for (const n of ["B", "C", "D", "E", "F"]) await upsertByKey(s, ctx, c, "t1", "team", "a1", { name: n });
  const d = (await s.coll(c).findOne({ "_m.key": "a1" }))!;
  is(d._m.rev, 6);
  is(d.v1.name, "F");
  is(d._h.length, 4);
  is(d._h[0].op, "create");
  eq(d._h[3].fields, ["name"]);
  await archiveByKey(s, ctx, c, "t1", "team", "a1");
  is(await getConfig(s, "t1", "team", "a1"), null);
  is(await s.coll(c).count(), 1); // không sinh dị bản
});

Deno.test("appendTx: idempotent, trước 2026 tách riêng, vượt ngưỡng mở collection mới", async () => {
  const s = new MemoryStore();
  const base = Date.UTC(2026, 11, 1);
  const items = [
    { _id: "old", at: Date.UTC(2025, 0, 1), data: { x: 0 } },
    { _id: "c1", at: base, data: { x: 1 } },
    { _id: "c2", at: base + 1000, data: { x: 2 } },
    { _id: "c3", at: base + 2000, data: { x: 3 } },
  ];
  const r = await appendTx(s, ctx, "t1", "call", items, { maxDocs: 2, maxBytes: 1e9 });
  is(r.inserted, 4);
  ok(r.collections.includes("t1_000000000"));
  is(r.collections.length, 3); // pre-epoch + 2 collection (ngưỡng 2 doc)
  const again = await appendTx(s, ctx, "t1", "call", items.slice(1, 2), { maxDocs: 2, maxBytes: 1e9 });
  is(again.inserted, 0);
  const idx = await s.coll("t1_config").find({ "_m.kind": "txCollection" });
  is(idx.filter((d) => d.v1.sealed).length, 1);
});

Deno.test("Secrets mã hoá / giải mã, safeEqual", async () => {
  const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const sec = new Secrets(key);
  const e = await sec.encrypt("pw");
  ok(Secrets.isEncrypted(e));
  is(await sec.encrypt(e), e);
  is(await sec.decrypt(e), "pw");
  ok(safeEqual("abc", "abc"));
  ok(!safeEqual("abc", "abd"));
  ok(!safeEqual("abc", "abcd"));
});

Deno.test("TtlCache hết hạn + invalidate", async () => {
  let t = 0;
  const c = new TtlCache<number>(10, 10, () => t);
  is(await c.getOr("a:1", () => Promise.resolve(1)), 1);
  t = 5;
  is(c.get("a:1"), 1);
  c.invalidate("a:");
  is(c.get("a:1"), undefined);
  c.set("b", 2);
  t = 100;
  is(c.get("b"), undefined);
});
