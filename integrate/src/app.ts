import { Hono, type MiddlewareHandler } from "hono";
import { basicAuth } from "hono/basic-auth";
import type { Config } from "./config.ts";
import { mongoHealth } from "./mongo.ts";

const started = new Date().toISOString();

/**
 * integrate.gcalls.co – backend cho call.gcalls.co (thay mobile.gcalls.co + auth.gcalls.co).
 *   GET /health        công khai: sống/chết + commit
 *   GET /health/mongo  Basic auth: ping Mongo Atlas
 */
export function createApp(cfg: Config, deps = { mongoHealth }) {
  const app = new Hono();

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

  app.notFound((c) => c.json({ ok: false, error: "not found" }, 404));
  return app;
}
