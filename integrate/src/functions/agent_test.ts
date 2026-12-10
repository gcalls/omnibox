import { deepStrictEqual as eq, strictEqual as is } from "node:assert";
import { MemoryStore } from "../db/store.ts";
import { runMigration } from "../migrate/run.ts";
import { mappers } from "../migrate/run.ts";
import "../migrate/mappers.ts";
import type { WriteCtx } from "../db/envelope.ts";
import { createApp } from "../app.ts";
import { loadConfig } from "../config.ts";
import { upsertByKey } from "../db/envelope.ts";
import { MemoryProjector, MemoryTxSource } from "../firebase.ts";

const ctx: WriteCtx = {
  env: "test",
  commit: "abc",
  by: "system",
  api: "migration",
  origin: "migration",
  historyMax: 50,
};
const limits = { maxDocs: 1000, maxBytes: 1e9 };

Deno.test("mapper agent_: tenant có _ và @, deleted → archive, verify với access-service.user", async () => {
  const userSvc = new MemoryStore(), accessSvc = new MemoryStore(), target = new MemoryStore();
  await userSvc.coll("agent_t0_tzZm7F").insertMany([
    {
      _id: "u1",
      _v: "1.0",
      role: "r1",
      idSip: "s1",
      idTeam: "tm",
      deleted: false,
      accessPermission: ["extension"],
    },
    { _id: "u2", _v: "1.0", role: "r1", idSip: null, deleted: true, accessPermission: [] }, // không có user → mồ côi
  ]);
  await userSvc.coll("agent_r1Tlh85p@").insertOne({
    _id: "u3",
    role: "r2",
    deleted: false,
    accessPermission: [],
  });
  await accessSvc.coll("user").insertMany([{ _id: "u1", idCallcenter: "t0_tzZm7F" }, {
    _id: "u3",
    idCallcenter: "other",
  }]);
  const m = mappers.get("user-service.agent_")!;
  const db = (n: string) => (n === "user-service" ? userSvc : accessSvc);

  const dry = await runMigration(userSvc, target, m, ctx, { dryRun: true, limits, db });
  eq(dry.byTenant, { "t0_tzZm7F": 1, "r1Tlh85p@": 1 }); // u2 mồ côi → bỏ qua
  is(dry.skipped, 1);
  is(dry.archived, 0);
  eq(dry.verify, { agentIdMatchesUser: 1, agentWithoutUser: 1, userInOtherTenant: 1 });

  const r = await runMigration(userSvc, target, m, ctx, { dryRun: false, limits, db });
  is(r.create, 2);
  const a = (await target.coll("t0_tzZm7F_config").findOne({ "_m.key": "u1" }))!;
  is(a._id, "u1");
  is(a._m.tenant, "t0_tzZm7F");
  is(a.v1.idSip, undefined); // §10.12: SIP thuộc integrator
  is(a.v1.deleted, undefined);
  is(a.v1.legacy, undefined);
  eq(a._m.origin.legacy, { db: "user-service", collection: "agent_t0_tzZm7F", _id: "u1" });
  is(a._m.origin.api, "migration");
  is(await target.coll("t0_tzZm7F_config").findOne({ "_m.key": "u2" }), null);
  is((await runMigration(userSvc, target, m, ctx, { dryRun: false, limits, db })).noop, 2);
});

Deno.test("agentList / agentGet trả đúng dạng cũ, directoryRebuild ghi bản chiếu", async () => {
  const store = new MemoryStore(), proj = new MemoryProjector();
  const t = "t0_tzZm7F";
  await upsertByKey(store, ctx, `${t}_config`, t, "callcenter", t, { apikey: "K" });
  await upsertByKey(store, ctx, `${t}_config`, t, "user", "u1", { email: "a@x.vn" });
  await upsertByKey(store, ctx, `${t}_config`, t, "agent", "u1", {
    role: "r1",
    idTeam: "tm",
    notes: "n",
  }, { _id: "u1" });
  await upsertByKey(store, ctx, `${t}_config`, t, "agent", "u2", { role: "r1" }, {
    _id: "u2",
    archived: true,
  });
  const app = createApp(loadConfig(() => undefined), {
    mongoHealth: () => Promise.resolve({ ok: true, ms: 0 }),
    store: () => store,
    auth: () => ({
      verifyIdToken: () => Promise.reject(),
      getClaims: () => Promise.resolve({}),
      setClaims: () => Promise.resolve(),
    }),
    projector: () => proj,
    txSource: () => new MemoryTxSource(),
  });
  const base = `/${encodeURIComponent(t)}/u1/K/mongodb`;
  const list = await (await app.request(`${base}/agentList`)).json();
  eq(list.result, [{ _id: "u1", role: "r1", idTeam: "tm", notes: "n", deleted: false }]);
  is((await (await app.request(`${base}/agentList?includeArchived=true`)).json()).result.length, 2);
  is((await (await app.request(`${base}/agentList?idTeam=x`)).json()).result.length, 0);
  eq((await (await app.request(`${base}/agentGet?idAgent=u2`)).json()).result.deleted, true);
  is((await app.request(`${base}/agentGet?idAgent=nope`)).status, 500);
  await upsertByKey(store, ctx, `${t}_config`, t, "role", "r1", { name: "Admin", roleLevel: "admin" }, {
    _id: "r1",
  });
  await upsertByKey(store, ctx, `${t}_config`, t, "team", "tm", { name: "Sales", leaders: ["u1"] }, {
    _id: "tm",
  });
  eq((await (await app.request(`${base}/directoryRebuild`, { method: "POST" })).json()).result, {
    agents: 1,
    roles: 1,
    teams: 1,
  });
  const dir = proj.docs.get(`${t}_config/directory`) as Record<string, unknown>;
  eq(dir.agents, [{ idAgent: "u1", role: "r1", idTeam: "tm", isLeader: false }]);
  eq(dir.roles, [{ idRole: "r1", name: "Admin", roleLevel: "admin" }]);
  eq(dir.teams, [{ idTeam: "tm", name: "Sales", leaders: ["u1"] }]);
  eq((await (await app.request(`${base}/roleGet?idRole=r1`)).json()).result, {
    _id: "r1",
    name: "Admin",
    roleLevel: "admin",
    deleted: false,
  });
  is((await (await app.request(`${base}/teamList`)).json()).result[0].name, "Sales");
  is((await app.request(`${base}/teamGet?idTeam=x`)).status, 500);
});

Deno.test("mapper role_ / team_: _id giữ nguyên, deleted → archive", async () => {
  const userSvc = new MemoryStore(), target = new MemoryStore();
  await userSvc.coll("role_t0_tzZm7F").insertMany([{
    _id: "r1",
    _v: "1.0",
    name: "Admin",
    roleLevel: "admin",
    deleted: false,
  }]);
  await userSvc.coll("team_t0_tzZm7F").insertMany([{
    _id: "tm",
    _v: "1.0",
    name: "Sales",
    leaders: ["u1"],
    deleted: true,
  }]);
  for (const src of ["user-service.role_", "user-service.team_"]) {
    is((await runMigration(userSvc, target, mappers.get(src)!, ctx, { dryRun: false, limits })).create, 1);
  }
  const r = (await target.coll("t0_tzZm7F_config").findOne({ "_m.kind": "role" }))!;
  eq([r._id, r.v1.name, r.v1.roleLevel, r._m.isArchived], ["r1", "Admin", "admin", false]);
  const tm = (await target.coll("t0_tzZm7F_config").findOne({ "_m.kind": "team" }))!;
  eq([tm._id, tm.v1.leaders, tm._m.isArchived], ["tm", ["u1"], true]);
});
