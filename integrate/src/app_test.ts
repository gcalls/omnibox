import { deepStrictEqual as eq, ok, strictEqual as is } from "node:assert";
import { createApp, type Deps } from "./app.ts";
import { loadConfig } from "./config.ts";
import { MemoryStore } from "./db/store.ts";
import { upsertByKey, type WriteCtx } from "./db/envelope.ts";
import { type AuthAdmin, type DecodedToken, MemoryProjector, MemoryTxSource } from "./firebase.ts";
import { maskPath } from "./router.ts";

const env: Record<string, string> = {
  BASIC_AUTH_USER: "u",
  BASIC_AUTH_PASS: "p",
  APP_COMMIT: "abc",
  APP_MODE: "test",
};
const cfg = loadConfig((k) => env[k]);
const seed: WriteCtx = {
  env: "test",
  commit: "abc",
  by: "system",
  api: "seed",
  origin: "seed",
  historyMax: 50,
};
const basic = { Authorization: "Basic " + btoa("u:p") };

class FakeAuth implements AuthAdmin {
  claims = new Map<string, Record<string, unknown>>();
  tokens = new Map<string, DecodedToken>();
  verifyIdToken(t: string) {
    const d = this.tokens.get(t);
    return d ? Promise.resolve(d) : Promise.reject(new Error("bad"));
  }
  getClaims(uid: string) {
    return Promise.resolve(this.claims.get(uid) ?? {});
  }
  setClaims(uid: string, c: Record<string, unknown>) {
    this.claims.set(uid, c);
    return Promise.resolve();
  }
}

async function setup() {
  const store = new MemoryStore();
  const auth = new FakeAuth();
  const proj = new MemoryProjector();
  const src = new MemoryTxSource();
  await upsertByKey(store, seed, "t1_config", "t1", "callcenter", "t1", {
    name: "Gcalls",
    realm: "gcalls",
    apikey: "KEY-OLD",
    auth: { oidc: { enabled: true, providerId: "oidc.gcalls" } },
  });
  await upsertByKey(store, seed, "t1_config", "t1", "user", "u1", { email: "a@x.vn", role: 2 });
  await upsertByKey(store, seed, "t2_config", "t2", "callcenter", "t2", { name: "Other", apikey: "K2" });
  await upsertByKey(store, seed, "t1_config", "t1", "user", "gone", { email: "g@x.vn" }, { archived: true });
  const deps: Deps = {
    mongoHealth: () => Promise.resolve({ ok: true, ms: 1, databases: ["x"] }),
    store: () => store,
    auth: () => auth,
    projector: () => proj,
    txSource: () => src,
  };
  return { app: createApp(cfg, deps), store, auth, proj, src };
}

Deno.test("/health công khai, /health/mongo cần basic auth", async () => {
  const { app } = await setup();
  is((await (await app.request("/health")).json()).commit, "abc");
  is((await app.request("/health/mongo")).status, 401);
  is((await app.request("/health/mongo", { headers: basic })).status, 200);
});

Deno.test("/auth/:tenant/options: tra theo tên/realm, không lộ user", async () => {
  const { app } = await setup();
  const r = await app.request("/auth/GCALLS/options");
  is(r.status, 200);
  eq(await r.json(), { ok: true, idTenant: "t1", methods: ["emailLink", "oidc"], providerId: "oidc.gcalls" });
  eq((await (await app.request("/auth/other/options")).json()).methods, ["emailLink"]);
  is((await app.request("/auth/nope/options")).status, 404);
});

Deno.test("/auth/session: claim tenants, bản chiếu, chặn provider sai / user archive", async () => {
  const { app, auth, proj } = await setup();
  const post = (token: string, idTenant: string) =>
    app.request("/auth/session", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ idTenant }),
    });
  auth.tokens.set("ok", {
    uid: "U",
    email: "A@x.vn",
    email_verified: true,
    firebase: { sign_in_provider: "emailLink" },
  });
  auth.tokens.set("oidc-other", {
    uid: "U",
    email: "a@x.vn",
    email_verified: true,
    firebase: { sign_in_provider: "oidc.other" },
  });
  auth.tokens.set("unverified", { uid: "V", email: "a@x.vn", email_verified: false });
  auth.tokens.set("archived", { uid: "G", email: "g@x.vn", email_verified: true });

  const r = await post("ok", "t1");
  is(r.status, 200);
  const j = await r.json();
  is(j.idUser, "u1");
  is(j.refreshToken, true);
  eq(auth.claims.get("U"), { tenants: { t1: "u1" } });
  ok(proj.docs.has("t1_config/tenant"));
  ok(proj.docs.has("t1_config/user_u1"));
  ok(!JSON.stringify([...proj.docs.values()]).includes("KEY-OLD")); // không chiếu apikey
  is((await (await post("ok", "t1")).json()).refreshToken, false); // claim không đổi
  is((await post("bad", "t1")).status, 401);
  is((await post("unverified", "t1")).status, 403);
  is((await post("oidc-other", "t1")).status, 403);
  is((await post("archived", "t1")).status, 403);
  is((await post("ok", "t2")).status, 403); // email không thuộc t2
});

Deno.test("route adapter: apiKey giữ giá trị cũ, header X-Api-Key, user archive, function lạ", async () => {
  const { app } = await setup();
  const r = await app.request("/t1/u1/KEY-OLD/mongodb/ping");
  is(r.status, 200);
  eq(await r.json(), { success: true, result: { tenant: "t1", idUser: "u1", rev: 1 } });
  is((await app.request("/t1/u1/-/mongodb/ping", { headers: { "X-Api-Key": "KEY-OLD" } })).status, 200);
  is((await app.request("/t1/u1/WRONG/mongodb/ping")).status, 401);
  is((await app.request("/t2/u1/KEY-OLD/mongodb/ping")).status, 401);
  is((await app.request("/t1/gone/KEY-OLD/mongodb/ping")).status, 403);
  is((await app.request("/t1/u1/KEY-OLD/mongodb/nope")).status, 404);
  is((await app.request("/t1/u1/KEY-OLD/mongodb/ping", { method: "POST" })).status, 405);
  is(maskPath("/t1/u1/KEY-OLD/mongodb/ping"), "/t1/u1/***/mongodb/ping");
});

Deno.test("/jobs/flush: Firestore → Mongo, chạy lại không ghi trùng", async () => {
  const { app, src, store } = await setup();
  src.add("t1_calls", "call-1", { at: Date.UTC(2026, 11, 9), phone: "090" });
  src.add("t1_agentLogs", "log-1", { at: Date.UTC(2026, 11, 9), status: "ready" });
  is((await app.request("/jobs/flush", { method: "POST" })).status, 401);
  const r = await (await app.request("/jobs/flush", { method: "POST", headers: basic })).json();
  eq(r.result.t1, { call: { read: 1, inserted: 1 }, agentLog: { read: 1, inserted: 1 } });
  const again = await (await app.request("/jobs/flush", { method: "POST", headers: basic })).json();
  eq(again.result.t1, {});
  const tx = (await store.listCollections()).filter((n) => /^t1_\d{9}$/.test(n));
  is(tx.length, 1);
  is(await store.coll(tx[0]).count(), 2);
});
