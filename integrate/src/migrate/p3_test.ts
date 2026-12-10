import { deepStrictEqual as eq, ok, strictEqual as is } from "node:assert";
import { MemoryStore } from "../db/store.ts";
import { mappers, runMigration } from "./run.ts";
import "./mappers_p3.ts";
import type { WriteCtx } from "../db/envelope.ts";
import { Secrets } from "../crypto.ts";

const ctx: WriteCtx = {
  env: "test",
  commit: "abc",
  by: "system",
  api: "migration",
  origin: "migration",
  historyMax: 50,
};
const limits = { maxDocs: 1000, maxBytes: 1e9 };
const KEY = btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
Deno.env.set("ENCRYPTION_KEY", KEY);

async function seed() {
  const tp = new MemoryStore(), us = new MemoryStore(), ac = new MemoryStore();
  await tp.coll("template").insertMany([
    {
      _id: "T1",
      name: "hubspot",
      type: "crm",
      idCallcenter: "all",
      parameters: { hapikey: "query", domain: "path" },
      iframe: true,
    },
    { _id: "T2", name: "vietguy", type: "SMS", idCallcenter: "all", parameters: { u: "body", pwd: "body" } },
    { _id: "T3", name: "cashbee688", type: "CRM", idCallcenter: "t1", createdAt: "2024-01-02T00:00:00Z" },
  ]);
  await tp.coll("endpoint").insertMany([
    {
      _id: "E1",
      name: "search_contact",
      method: "GET",
      url: "https://x/{{phone}}",
      type: "get_data",
      idTemplate: "T1",
    },
    { _id: "E2", name: "send_sms", method: "POST", url: "https://v/sms", type: "send_sms", idTemplate: "T2" },
    {
      _id: "E3",
      name: "search_bitrix",
      method: "GET",
      url: "https://a.bitrix24.vn/x",
      integrator: "bitrix24",
    },
    {
      _id: "E4",
      name: "search_bitrix",
      method: "GET",
      url: "https://b.bitrix24.vn/y",
      integrator: "bitrix24",
    },
  ]);
  await tp.coll("integrator").insertMany([
    {
      _id: "I1",
      idCallcenter: "t1",
      idTemplate: "T1",
      host: "https://api.hubapi.com",
      description: "HubSpot CSKH",
      fields: { hapikey: "SECRET-1", domain: "acme" },
      iframe: [{ label: "Contact", col: "3" }],
      info: {
        dataFunction: [{ endpointName: "search_contact" }],
        logFunction: [{ endpointName: "log" }],
        portalId: "9",
      },
    },
    {
      _id: "I2",
      idCallcenter: "t1",
      integrator: "bitrix24",
      host: "b.bitrix24.vn",
      fields: { Authorization: "Basic xyz" },
    },
    { _id: "I3", idCallcenter: "t1", idTemplate: "T1", deleted: true },
    { _id: "I4", idCallcenter: "outside", idTemplate: "T1" },
  ]);
  await tp.coll("vietguy").insertOne({
    _id: "V1",
    idCallcenter: "t1",
    u: "user1",
    pwd: "P@ss",
    brand: "GCALLS",
  });
  await us.coll("agent_t1").insertMany([{ _id: "a1" }, { _id: "a2", deleted: true }, { _id: "a3" }]);
  await us.coll("agent_t2").insertOne({ _id: "b1" });
  await ac.coll("user").insertMany([{ _id: "a1" }, { _id: "a2" }, { _id: "b1" }]);
  const db = (n: string) => (n === "third-party-service" ? tp : n === "user-service" ? us : ac);
  return { tp, db };
}

Deno.test("P3 template: endpoint lồng vào template, provides/channels, visibility, schema hợp lệ", async () => {
  const { tp, db } = await seed();
  const target = new MemoryStore();
  const r = await runMigration(tp, target, mappers.get("third-party-service.template")!, ctx, {
    dryRun: false,
    limits,
    db,
  });
  eq(r.rejected, {});
  is(r.create, 3);
  const vg = (await target.coll("global_config").findOne({ "_m.key": "vietguy@1.0.0" }))!;
  eq(vg.v1.provides, ["sms"]);
  eq(vg.v1.channels, { sms: { endpoint: "send_sms" } });
  is(vg.v1.endpoints[0].op, "write");
  const hs = (await target.coll("global_config").findOne({ "_m.key": "hubspot@1.0.0" }))!;
  eq(hs.v1.auth.parameters.map((p: { name: string; secret: boolean }) => [p.name, p.secret]), [[
    "hapikey",
    true,
  ], ["domain", false]]);
  eq(hs.v1.tab, { label: "hubspot", script: null });
  const cb = (await target.coll("global_config").findOne({ "_m.key": "cashbee688@1.0.0" }))!;
  eq(cb.v1.market.tenants, ["t1"]);
  is(cb.v1.market.visibility, "private");
  is(cb._m.createdAt, Date.parse("2024-01-02T00:00:00Z"));
});

// Mapper integrator cũ (connector nằm trong mảng, integrator 0.1.0) – tạm bỏ qua, viết lại theo connector 0.1.0 /
// integrator 0.2.0 (§10.12a) ở bước kế tiếp.
Deno.test({ name: "P3 integrator (mapper cũ, chờ viết lại)", ignore: true }, async () => {
  const { tp, db } = await seed();
  const target = new MemoryStore();
  const m = mappers.get("third-party-service.integrator")!;
  const r = await runMigration(tp, target, m, ctx, { dryRun: false, limits, db });
  eq(r.rejected, {});
  eq(r.byTenant, { t1: 1 });
  is(r.skipped, 0);
  const d = (await target.coll("t1_config").findOne({ "_m.key": "default" }))!;
  eq(d.v1.members, ["a1"]); // a2 đã xoá, a3 không có user
  eq(d.v1.connectors.map((c: { id: string }) => c.id), ["I1", "I2", "vietguy:V1"]);
  const [hub, bitrix, vg] = d.v1.connectors;
  is(hub.spec.from, "hubspot@1.0.0");
  is(hub.spec.inline.name, "hubspot");
  eq(hub.spec.inline.endpoints.map((e: { name: string }) => e.name), ["search_contact"]); // chép, không tham chiếu
  eq(hub.spec.inline.auth.parameters.map((p: { name: string }) => p.name), ["hapikey", "domain"]);
  is(bitrix.spec.from, null);
  eq(hub.config, { host: "https://api.hubapi.com" });
  eq(hub.accounts[0].config, { domain: "acme" });
  ok(Secrets.isEncrypted(hub.accounts[0].credentials.hapikey));
  is(await new Secrets(KEY).decrypt(hub.accounts[0].credentials.hapikey), "SECRET-1");
  eq(hub.settings, { portalId: "9" });
  // bitrix24: 2 dạng cùng tên → chọn theo host
  eq(bitrix.spec.inline.endpoints.map((e: { name: string; url: string }) => [e.name, e.url]), [[
    "search_bitrix",
    "https://b.bitrix24.vn/y",
  ]]);
  eq(vg.accounts[0].config, { brand: "GCALLS" });
  eq(Object.keys(vg.accounts[0].credentials).sort(), ["pwd", "u"]);
  eq(d.v1.iframe.tabs, [{
    label: "HubSpot CSKH",
    uses: ["I1"],
    script: null,
    layout: [{ label: "Contact", col: "3" }],
    steps: [{ endpointName: "search_contact" }],
    actions: null,
  }]);
  eq(d.v1.hooks, [{ on: "callEnded", connector: "I1", steps: [{ endpointName: "log" }] }]);
  const again = await runMigration(tp, target, m, ctx, { dryRun: false, limits, db });
  is(again.noop, 1);
  is(again.checksum, r.checksum);
  is((again.verify as Record<string, number>)["integrator: đã xoá → bỏ"], 1);
  is((again.verify as Record<string, number>)["integrator: tenant ngoài 26 → bỏ"], 1);
  is((again.verify as Record<string, number>)["tenant không có tích hợp nào"], 1);
});

Deno.test("P3 template dựng tay: bitrix24 hợp lệ schema, alias theo nguồn, đánh dấu eol", async () => {
  const target = new MemoryStore();
  const r = await runMigration(new MemoryStore(), target, mappers.get("curated.template")!, ctx, {
    dryRun: false,
    limits,
  });
  eq(r.rejected, {});
  is(r.create, 1);
  const t = (await target.coll("global_config").findOne({ "_m.key": "bitrix24@1.0.0" }))!;
  is(t.v1.endpoints.length, 16);
  const act = t.v1.endpoints.find((e: { name: string }) => e.name === "add_activity");
  eq([act.status, act.replacement], ["eol", "crm.activity.todo.add"]);
  ok(t.v1.endpoints.every((e: { url: string }) => e.url.startsWith("{host}/rest/{authPath}/")));
  const names = t.v1.endpoints.map((e: { name: string }) => e.name);
  is(new Set(names).size, names.length);
});
