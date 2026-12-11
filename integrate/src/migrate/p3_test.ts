import { deepStrictEqual as eq, ok, strictEqual as is } from "node:assert";
import { MemoryStore } from "../db/store.ts";
import { mappers, runMigration } from "./run.ts";
import "./mappers_p3.ts";
import "./mappers.ts";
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
Deno.env.set(
  "P3_GCALLS_INTEGRATION_JSON",
  JSON.stringify([
    { name: ["kynaforkids"], listDomain: ["admin.kyna.example"] },
    { name: ["freshdesk"], listDomain: ["acme.freshdesk.com", "khac.freshdesk.com"] },
  ]),
);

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
    {
      _id: "T3",
      name: "zoho",
      parameters: { client_id: "body", client_secret: "body", refresh_token: "body" },
    },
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
      _id: "E2b",
      name: "balance",
      method: "GET",
      url: "https://api-v2.vietguys.biz:4438/balance",
      idTemplate: "T2",
    },
    {
      _id: "E3",
      name: "find",
      method: "GET",
      url: "https://{domain}.pipedrive.com/v1/persons/find",
      integrator: "pipedrive",
    },
    {
      _id: "E4",
      name: "get_token",
      method: "POST",
      url: "https://accounts.zoho.com/oauth/v2/token",
      type: "auth",
      idTemplate: "T3",
    },
    {
      _id: "E5",
      name: "search_zoho",
      method: "GET",
      url: "https://www.zohoapis.com/crm/v2/Contacts/search",
      idTemplate: "T3",
    },
  ]);
  await tp.coll("integrator").insertMany([
    // 2 bản trùng hệt (khác host trang) → 1 connector
    {
      _id: "I1",
      idCallcenter: "t1",
      idTemplate: "T1",
      host: "https://a.example.com/x",
      description: "FD pat-na1-abcdef",
      fields: { domain: "acme", apiKey: "K1" },
      info: {
        dataFunction: [{ templateName: "freshdesk", endpointName: "search_contact" }],
        renderTooltip: [{ path: "/contacts", element: ".phone;input[name=tel]" }],
      },
    },
    {
      _id: "I2",
      idCallcenter: "t1",
      idTemplate: "T1",
      host: "b.example.com",
      fields: { domain: "acme", apiKey: "K1" },
      info: { dataFunction: [{ templateName: "freshdesk", endpointName: "search_contact" }] },
    },
    { _id: "I3", idCallcenter: "t1", idTemplate: "T1", fields: { domain: "acme", apiKey: "K2" } }, // cùng org → account
    { _id: "I4", idCallcenter: "t1", idTemplate: "T1", fields: { domain: "other", apiKey: "K3" } }, // org khác
    {
      _id: "I5",
      idCallcenter: "t1",
      idTemplate: "T2",
      fields: { u: "user", pwd: "P1", from: "GCALLS" },
      info: { logFunction: [{ templateName: "vietguy", endpointName: "send_sms" }] },
    },
    { _id: "I6", idCallcenter: "t1", integrator: "pipedrive", fields: { domain: "pd", api_token: "X" } },
    {
      _id: "Z1",
      idCallcenter: "t1",
      idTemplate: "T3",
      fields: { client_id: "c", client_secret: "s", refresh_token: "r" },
    },
    { _id: "U1", idCallcenter: "t1", idTemplate: "T9", host: "https://admin.kyna.example" }, // chỉ whitelist
    {
      _id: "Q1",
      idCallcenter: "t1",
      idTemplate: "T8",
      info: {
        preLogFunction: [{
          quickOpenUrl: {
            Url: "https://ktdc.vnresource.net/call?p=PHONE",
            replaceData: [{ PHONE: "phoneNumber" }],
          },
        }],
      },
    },
    {
      _id: "61a480e2f53b9a001bc2d10f",
      idCallcenter: "t1",
      idTemplate: "T1",
      fields: { domain: "dead", apiKey: "Z" },
    },
  ]);
  await tp.coll("vietguy").insertMany([
    { _id: "V1", idCallcenter: "t1", account: "user", password: "P1", brand: "ANMUM" },
    { _id: "V2", idCallcenter: "t1", account: "user", password: "OLD", brand: "X" },
  ]);
  await tp.coll("hubspot").insertOne({ _id: "H1", idCallcenter: "t1", hapikey: "dead" });
  await tp.coll("mio").insertOne({ _id: "M1", idCallcenter: "t1", client_id: "c", secure_secret: "s" });
  await tp.coll("nhanh").insertOne({ _id: "N1", idCallcenter: "r1Tlh85p@", secretKey: "x" });
  await us.coll("agent_t1").insertMany([{ _id: "a1", idSip: "S1" }, { _id: "a2", idSip: "S9" }]);
  await us.coll("sipAccount_t1").insertMany([
    {
      _id: "S1",
      extension: "101",
      domain: "Pbx.Example",
      websocket: "ws.example:7444",
      password: "pw1",
      proxy: "",
    },
    { _id: "S2", extension: "102", domain: "pbx.example", websocket: "ws.example:7444", password: "pw2" },
    { _id: "S3", extension: "101", domain: "pbx.example", websocket: "ws.example:7444", password: "dup" },
    { _id: "S4", extension: "103", domain: "pbx.example", websocket: "ws.example:7444", deleted: true },
    { _id: "S5", extension: "", domain: "other.example", websocket: "ws.example:7444", password: "pw5" },
    { _id: "S6", extension: "101", domain: "pbx.example", websocket: "ws2.example:7444", password: "pw6" }, // PBX khác
    { _id: "S7", extension: "104", domain: "pbx.example", websocket: "sbc.example:7443", password: "pw7" }, // SBC cũ
  ]);
  await us.coll("agent_r1Tlh85p@").insertOne({ _id: "b1" });
  await ac.coll("user").insertMany([{ _id: "a1" }, { _id: "a2" }, { _id: "b1" }]);
  const db = (n: string) => (n === "third-party-service" ? tp : n === "user-service" ? us : ac);
  return { tp, db };
}

Deno.test("P3 §10.12b: connector 1 host + authProfiles, links/newTab, hooks trigger+actions, iframe, webScan", async () => {
  const { tp, db } = await seed2();
  const target = new MemoryStore();
  const m = mappers.get("third-party-service.integrator")!;
  const r = await runMigration(tp, target, m, ctx, { dryRun: false, limits, db });
  eq(r.rejected, {});
  const cs = await target.coll("t1_config").find({ "_m.kind": "connector" });
  const by = (k: string) => cs.find((c) => c._m.key === k)!.v1;
  const vgKeys = cs.map((c) => c._m.key).filter((k: string) => k.startsWith("I5@"));
  is(vgKeys.length, 2); // vietguys 2 host → 2 connector
  const fps = cs.map((c) => c.v1.fingerprint);
  is(new Set(fps).size, fps.length);
  // freshdesk: 1 host, endpoint path + auth legacy, gộp I2, account I3
  const fd = by("I1");
  is(fd.host, "https://{domain}.freshdesk.com");
  eq(fd.endpoints.map((e: { path: string; auth: string }) => [e.path, e.auth]), [[
    "/api/v2/contacts",
    "legacy",
  ]]);
  eq(fd.authProfiles.map((p: { type: string }) => p.type), ["none", "legacy"]);
  eq(fd.mergedFrom, ["I1", "I2", "I3"]);
  is(fd.credentials.length, 2);
  is(fd.label, "FD ‹che›");
  ok(Secrets.isEncrypted(fd.credentials[0].secrets.legacy.apiKey));
  // zoho: endpoint auth ở host khác → tokenRequest trong hồ sơ, connector chỉ host dữ liệu
  const z = by("Z1");
  is(z.host, "https://www.zohoapis.com");
  is(z.endpoints.length, 1);
  const lp = z.authProfiles.find((p: { id: string }) => p.id === "legacy");
  is(lp.tokenRequest.url, "https://accounts.zoho.com/oauth/v2/token");
  is(lp.suggest, "oauth2|tokenEndpoint");
  // vietguys: chỉ connector có send_sms provides sms + sender
  const sms = vgKeys.map(by).find((c: { spec: { provides: string[] } }) => c.spec.provides.includes("sms"));
  eq(sms.credentials[0].senders, ["ANMUM", "GCALLS"]);
  eq(sms.credentials.map((a: { id: string }) => a.id), ["default", "gen1-V2"]);
  // pipedrive /persons/find đã gỡ
  is(by("I6").endpoints[0].status, "dead");
  // quickOpenUrl → connector chỉ link
  const lk = cs.find((c) => String(c._m.key).startsWith("Q1@link-"))!.v1;
  eq([lk.host, lk.links[0].name, lk.links[0].path], [
    "https://ktdc.vnresource.net",
    "quickOpen",
    "/call?p=PHONE",
  ]);
  // mio
  const mio = by("mio-M1");
  eq([mio.endpoints[0].auth, mio.authProfiles[1].type], ["sign", "signature"]);
  ok(mio.pending.includes("MIO_DOMAIN"));
  // integrator
  const integ = (await target.coll("t1_config").findOne({ "_m.kind": "integrator" }))!.v1;
  eq(integ.members, ["a1", "a2"]);
  ok(!integ.connectors.includes("U1")); // custom callbox không phải connector
  // kynaforkids: chỉ whitelist website → webScan, không tab
  is(integ.iframe.tabs.filter((t: { uses: string[] }) => !t.uses.length).length, 0);
  // các mục chỉ whitelist (không selector) gộp thành 1 mục, hosts = hợp
  const wsU = integ.webScan.find((w: { hosts: string[] }) => w.hosts.includes("admin.kyna.example"));
  eq([wsU.selectors, wsU.hosts.includes("b.example.com")], [[], true]);
  const tabFd = integ.iframe.tabs.find((t: { uses: string[] }) => t.uses.includes("I1"));
  ok(tabFd.legacySteps.dataFunction);
  const start = integ.hooks.find((h: { trigger: { on: string } }) => h.trigger.on === "callStarted");
  eq([start.trigger.delayMs, start.actions[0].type, start.actions[0].link], [2000, "newTab", "quickOpen"]);
  const end = integ.hooks.find((h: { trigger: { on: string } }) => h.trigger.on === "callEnded");
  eq([end.actions[0].type, end.actions[0].endpoint], ["callApi", "send_sms"]);
  const wsFd = integ.webScan.find((w: { id: string }) => w.id === "I1");
  eq(wsFd.selectors, [".phone", "input[name=tel]"]);
  eq(wsFd.hosts, ["a.example.com", "acme.freshdesk.com"]); // brand dùng chung: chỉ domain trùng host API, không lấy khac.freshdesk.com
  // r1Tlh85p@: nhanh bị loại → không có gì
  is(
    (await target.coll("r1Tlh85p@_config").find({ "_m.kind": { $in: ["connector", "integrator"] } })).length,
    0,
  );
  // SIP: 1 connector (ws + domain), 2 account (S3 trùng 101@domain bị bỏ, S4 đã xoá), users từ agent.idSip
  const sips = cs.filter((c) => c.v1.spec.name === "sip");
  is(sips.length, 3); // 1 (PBX, domain) = 1 connector; SBC bị bỏ
  const sip =
    sips.find((c) => c.v1.host === "wss://ws.example:7444" && c.v1.config.domain === "pbx.example")!.v1;
  eq(
    sips.find((c) => c.v1.host === "wss://ws2.example:7444")!.v1.credentials.map((a: { id: string }) => a.id),
    ["S6"],
  );
  is(r.verify!["sip: websocket SBC (cũ, không dùng) → bỏ"], 1);
  eq(sips.find((c) => c.v1.config.domain === "other.example")!.v1.credentials[0].config.extension, ""); // rỗng vẫn hợp lệ
  eq(sip.credentials.map((a: { shareable: boolean }) => a.shareable), [false, false]);
  eq([sip.host, sip.config, sip.authProfiles[0].type], [
    "wss://ws.example:7444",
    { domain: "pbx.example" },
    "sip",
  ]);
  eq(sip.credentials.map((a: { id: string; users: string[] }) => [a.id, a.users]), [["S1", ["a1"]], [
    "S2",
    [],
  ]]);
  ok(String(sip.credentials[0].secrets.sip.password).startsWith("enc:v1:"));
  ok(!JSON.stringify(sip).includes("pw1"));
  ok(integ.connectors.includes(cs.find((c) => c.v1.spec.name === "sip")!._m.key));
  // shareable = false mà gán 2 user → bị chặn
  const { checkKind } = await import("../schema/registry.ts");
  const bad = structuredClone(sip);
  bad.credentials[0].users = ["a1", "a2"];
  ok(checkKind("connector", bad).some((e) => e.includes("shareable")));
  delete bad.credentials[1].config.extension;
  ok(checkKind("connector", bad).some((e) => e.includes("extension")));
  is(r.verify!["sip: ⚠ trùng máy nhánh@domain trên cùng PBX → bỏ bản sau"], 1);
  is(r.verify!["sip: ⚠ agent.idSip trỏ tới account không còn"], 1);
  const again = await runMigration(tp, target, m, ctx, { dryRun: false, limits, db });
  is(again.checksum, r.checksum);
  is(again.noop, r.create);
});

Deno.test("P1 agentLogs_ → giao dịch agentLog (bỏ agent không có user)", async () => {
  const us = new MemoryStore(), ac = new MemoryStore(), target = new MemoryStore();
  await ac.coll("user").insertOne({ _id: "a1" });
  await us.coll("agentLogs_t1").insertMany([
    {
      _id: "L1",
      idAgent: "a1",
      status: "online",
      device: "web",
      createdAt: Date.UTC(2026, 10, 1),
      deleted: false,
      _v: "1.0",
    },
    {
      _id: "L2",
      idAgent: "zz",
      status: "offline",
      device: "ios",
      createdAt: Date.UTC(2026, 10, 2),
      deleted: false,
    },
  ]);
  const db = (n: string) => (n === "user-service" ? us : ac);
  const m = mappers.get("user-service.agentLogs_")!;
  const r = await runMigration(us, target, m, ctx, { dryRun: false, limits, db });
  eq(r.rejected, {});
  is(r.txInserted, 1);
  const names = (await target.listCollections()).filter((n) => /^t1_\d{9}$/.test(n));
  const logs = await target.coll(names[0]).find({});
  eq(logs[0].v1, { idAgent: "a1", status: "online", device: "web", note: null });
  is(r.verify!["bỏ: agent không có user"], 1);
});
