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

async function seed2() {
  const tp = new MemoryStore(), us = new MemoryStore(), ac = new MemoryStore();
  await tp.coll("template").insertMany([
    { _id: "T1", name: "freshdesk", parameters: { apiKey: "header", domain: "path" } },
    { _id: "T2", name: "vietguy", type: "SMS", parameters: { u: "body", pwd: "body", from: "body" } },
    { _id: "T8", name: "pcs" },
    { _id: "T9", name: "kynaforkids" },
  ]);
  await tp.coll("endpoint").insertMany([
    {
      _id: "E1",
      name: "search_contact",
      method: "GET",
      url: "https://{{domain}}.freshdesk.com/api/v2/contacts",
      idTemplate: "T1",
    },
    {
      _id: "E2",
      name: "send_sms",
      method: "POST",
      url: "https://cloudsms.vietguys.biz:4438/api/",
      type: "send_sms",
      idTemplate: "T2",
    },
    {
      _id: "E3",
      name: "find",
      method: "GET",
      url: "https://{domain}.pipedrive.com/v1/persons/find",
      integrator: "pipedrive",
    },
  ]);
  await tp.coll("integrator").insertMany([
    // 2 bản trùng hệt (khác host trang) → 1 connector, hosts gộp
    {
      _id: "I1",
      idCallcenter: "t1",
      idTemplate: "T1",
      host: "https://a.example.com/x",
      description: "FD pat-na1-abcdef",
      fields: { domain: "acme", apiKey: "K1" },
      info: { dataFunction: [{ endpointName: "search_contact" }] },
    },
    {
      _id: "I2",
      idCallcenter: "t1",
      idTemplate: "T1",
      host: "b.example.com",
      fields: { domain: "acme", apiKey: "K1" },
      info: { dataFunction: [{ endpointName: "search_contact" }] },
    },
    // cùng org (domain) khác key → account thứ 2
    { _id: "I3", idCallcenter: "t1", idTemplate: "T1", fields: { domain: "acme", apiKey: "K2" } },
    // org khác → connector riêng
    { _id: "I4", idCallcenter: "t1", idTemplate: "T1", fields: { domain: "other", apiKey: "K3" } },
    // vietguy, brandname là sender
    { _id: "I5", idCallcenter: "t1", idTemplate: "T2", fields: { u: "user", pwd: "P1", from: "GCALLS" } },
    // pipedrive kiểu cũ: /persons/find đã gỡ
    { _id: "I6", idCallcenter: "t1", integrator: "pipedrive", fields: { domain: "pd", api_token: "X" } },
    // 2 connector chỉ UI khác template cũ → không gộp
    { _id: "U1", idCallcenter: "t1", idTemplate: "T9", iframe: [{ label: "A" }] },
    { _id: "U2", idCallcenter: "t1", idTemplate: "T8", iframe: [{ label: "B" }] },
    // bị loại (p3_exclude)
    {
      _id: "61a480e2f53b9a001bc2d10f",
      idCallcenter: "t1",
      idTemplate: "T1",
      fields: { domain: "dead", apiKey: "Z" },
    },
  ]);
  await tp.coll("vietguy").insertMany([
    { _id: "V1", idCallcenter: "t1", account: "user", password: "P1", brand: "ANMUM" }, // cùng credential → sender
    { _id: "V2", idCallcenter: "t1", account: "user", password: "OLD", brand: "X" }, // khác → account dự phòng
  ]);
  await tp.coll("hubspot").insertOne({ _id: "H1", idCallcenter: "t1", hapikey: "dead" });
  await tp.coll("mio").insertOne({ _id: "M1", idCallcenter: "t1", client_id: "c", secure_secret: "s" });
  await tp.coll("nhanh").insertOne({ _id: "N1", idCallcenter: "r1Tlh85p@", secretKey: "x" });
  await us.coll("agent_t1").insertMany([{ _id: "a1" }, { _id: "a2" }]);
  await us.coll("agent_r1Tlh85p@").insertOne({ _id: "b1" });
  await ac.coll("user").insertMany([{ _id: "a1" }, { _id: "a2" }, { _id: "b1" }]);
  const db = (n: string) => (n === "third-party-service" ? tp : n === "user-service" ? us : ac);
  return { tp, db };
}

Deno.test("P3 connector + integrator (§10.12a): gộp trùng, account cùng org, sender, mio, loại, tham chiếu key", async () => {
  const { tp, db } = await seed2();
  const target = new MemoryStore();
  const m = mappers.get("third-party-service.integrator")!;
  const r = await runMigration(tp, target, m, ctx, { dryRun: false, limits, db });
  eq(r.rejected, {});
  const cs = await target.coll("t1_config").find({ "_m.kind": "connector" });
  eq(cs.map((c) => c._m.key).sort(), ["I1", "I4", "I5", "I6", "U1", "U2", "mio-M1"]);
  const fps = cs.map((c) => c.v1.fingerprint);
  is(new Set(fps).size, fps.length); // không đụng unique fingerprint
  const fd = cs.find((c) => c._m.key === "I1")!.v1;
  eq(fd.hosts, ["a.example.com", "b.example.com"]);
  eq(fd.mergedFrom, ["I1", "I2", "I3"]);
  is(fd.accounts.length, 2); // K1 (default, "*") + K2 (cùng org, users rỗng)
  eq(fd.accounts[1].users, []);
  is(fd.label, "FD ‹che›");
  is(fd.spec.from, "freshdesk@1.0.0");
  is(fd.spec.inline.endpoints[0].url, "https://{domain}.freshdesk.com/api/v2/contacts");
  ok(Secrets.isEncrypted(fd.accounts[0].credentials.apiKey));
  eq(fd.config, { domain: "acme" });
  is(fd.fingerprint.length, 64);
  const vg = cs.find((c) => c._m.key === "I5")!.v1;
  eq(vg.spec.inline.provides, ["sms"]);
  eq(vg.accounts[0].senders, ["ANMUM", "GCALLS"]);
  eq(vg.accounts.map((a: { id: string; users: string[] }) => [a.id, a.users]), [["default", ["*"]], [
    "gen1-V2",
    [],
  ]]);
  ok(!("from" in vg.accounts[0].credentials)); // brandname không nằm trong credential
  const pd = cs.find((c) => c._m.key === "I6")!.v1;
  is(pd.spec.from, "pipedrive@1.0.0");
  eq([pd.spec.inline.endpoints[0].status, pd.spec.inline.endpoints[0].replacement], [
    "dead",
    "GET /api/v2/persons/search",
  ]);
  const mio = cs.find((c) => c._m.key === "mio-M1")!.v1;
  eq([mio.spec.from, mio.spec.inline.engine], [null, "m-integrate-service/mio"]);
  const integ = (await target.coll("t1_config").findOne({ "_m.kind": "integrator" }))!.v1;
  eq(integ.members, ["a1", "a2"]);
  eq(integ.connectors, ["I1", "I4", "I5", "I6", "U1", "U2", "mio-M1"]);
  is(integ.iframe.tabs.length, 3); // I1 và I2 cùng tab → gộp; U1, U2 mỗi cái 1 tab
  eq(integ.iframe.tabs.map((t: { uses: string[] }) => t.uses[0]), ["I1", "U1", "U2"]);
  // r1Tlh85p@: nhanh bị loại → không có connector, không có integrator
  is(
    (await target.coll("r1Tlh85p@_config").find({ "_m.kind": { $in: ["connector", "integrator"] } })).length,
    0,
  );
  const v = r.verify as Record<string, number>;
  is(v["integrator: loại theo p3_exclude (host không còn)"], 1);
  is(v["hubspot thế hệ 1: bỏ (hapikey ngừng 2022-11-30)"], 1);
  is(v["nhanh: loại theo p3_exclude"], 1);
  const again = await runMigration(tp, target, m, ctx, { dryRun: false, limits, db });
  is(again.checksum, r.checksum);
  is(again.noop, r.create);
});
