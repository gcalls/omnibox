import { Hono, type MiddlewareHandler } from "hono";
import { basicAuth } from "hono/basic-auth";
import { cors } from "hono/cors";
import type { Config } from "./config.ts";
import { mongo, mongoHealth } from "./mongo.ts";
import type { Store } from "./db/store.ts";
import { MongoStore } from "./db/mongo_store.ts";
import { TenantDirectory } from "./tenants.ts";
import {
  type AuthAdmin,
  firebaseAuth,
  firestoreProjector,
  firestoreTxSource,
  type Projector,
  type TxSource,
} from "./firebase.ts";
import { authRoutes } from "./auth.ts";
import { adapterRoutes, maskPath } from "./router.ts";
import { flushTenant } from "./jobs/flush.ts";
import "./functions/agent.ts";

const started = new Date().toISOString();

export interface Deps {
  mongoHealth: typeof mongoHealth;
  store: () => Store;
  auth: () => AuthAdmin;
  projector: () => Projector;
  txSource: () => TxSource;
}

/** phụ thuộc thật – tạo lười để /health không cần Mongo/Firebase */
export function realDeps(cfg: Config): Deps {
  let store: Store | undefined,
    auth: AuthAdmin | undefined,
    proj: Projector | undefined,
    src: TxSource | undefined;
  return {
    mongoHealth,
    store: () => (store ??= new MongoStore(mongo(cfg.mongoSrv).db(cfg.mongoDb))),
    auth: () => (auth ??= firebaseAuth(cfg)),
    projector: () => (proj ??= firestoreProjector(cfg)),
    txSource: () => (src ??= firestoreTxSource(cfg)),
  };
}

/**
 * integrate.gcalls.co – backend cho call.gcalls.co (thay mobile.gcalls.co + auth.gcalls.co).
 *   GET  /health                       công khai: sống/chết + commit
 *   GET  /health/mongo                 Basic auth: ping Mongo Atlas
 *   GET  /auth/:tenant/options         công khai (§12.4)
 *   POST /auth/session                 Firebase ID token → claim tenants + bản chiếu Firestore
 *   POST /jobs/flush                   Basic auth (Cloud Scheduler sau): Firestore → Mongo
 *   GET|POST /:idTenant/:idUser/:apiKey/:adapter/:fn   admin, thay đổi hàng loạt, so I/O (§10.3)
 */
export function createApp(cfg: Config, deps: Deps = realDeps(cfg)) {
  const app = new Hono();
  let dir: TenantDirectory | undefined;
  const tenants = () => (dir ??= new TenantDirectory(deps.store()));

  // log không bao giờ in apiKey
  app.use("*", async (c, next) => {
    const t0 = performance.now();
    await next();
    c.res.headers.set("Server-Timing", `app;dur=${(performance.now() - t0).toFixed(1)}`);
    if (c.req.path !== "/health") {
      console.log(
        `${c.req.method} ${maskPath(c.req.path)} ${c.res.status} ${Math.round(performance.now() - t0)}ms`,
      );
    }
  });
  app.use(
    "*",
    cors({ origin: cfg.corsOrigins, allowHeaders: ["Authorization", "Content-Type", "X-Api-Key"] }),
  );

  app.get(
    "/health",
    (c) => c.json({ ok: true, service: "integrate", mode: cfg.mode, commit: cfg.commit, started }),
  );

  const guard: MiddlewareHandler = cfg.basicUser && cfg.basicPass
    ? basicAuth({ username: cfg.basicUser, password: cfg.basicPass })
    : (c) => Promise.resolve(c.json({ ok: false, error: "basic auth chưa cấu hình" }, 503));

  app.get("/health/mongo", guard, async (c) => {
    const r = await deps.mongoHealth(cfg.mongoSrv);
    return c.json({ ...r, service: "integrate" }, r.ok ? 200 : 503);
  });

  app.route("/auth", authRoutes({ store: deps.store, tenants, auth: deps.auth, projector: deps.projector }));

  app.post("/jobs/flush", guard, async (c) => {
    const ctx = {
      env: cfg.mode,
      commit: cfg.commit,
      by: "system",
      api: "job:flush",
      origin: "job" as const,
      historyMax: cfg.historyMax,
    };
    const result: Record<string, unknown> = {};
    for (const t of await tenants().list()) {
      result[t] = await flushTenant(deps.store(), deps.txSource(), ctx, t, {
        maxDocs: cfg.txMaxDocs,
        maxBytes: cfg.txMaxBytes,
      });
    }
    return c.json({ ok: true, result });
  });

  app.route("/", adapterRoutes(cfg, deps.store, deps.projector));

  app.notFound((c) => c.json({ ok: false, error: "not found" }, 404));
  return app;
}
