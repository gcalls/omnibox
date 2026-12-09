import { strictEqual as assertEquals } from "node:assert";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const env: Record<string, string> = { BASIC_AUTH_USER: "u", BASIC_AUTH_PASS: "p", APP_COMMIT: "abc" };
const fake = { mongoHealth: () => Promise.resolve({ ok: true, ms: 1, databases: ["x"] }) };
const app = createApp(loadConfig((k) => env[k]), fake);

Deno.test("/healthz công khai", async () => {
  const r = await app.request("/healthz");
  assertEquals(r.status, 200);
  assertEquals((await r.json()).commit, "abc");
});

Deno.test("/healthz/mongo cần basic auth", async () => {
  assertEquals((await app.request("/healthz/mongo")).status, 401);
  const r = await app.request("/healthz/mongo", { headers: { Authorization: "Basic " + btoa("u:p") } });
  assertEquals(r.status, 200);
});

Deno.test("/healthz/mongo 503 khi chưa cấu hình basic auth", async () => {
  const a = createApp(loadConfig(() => undefined), fake);
  assertEquals((await a.request("/healthz/mongo")).status, 503);
});
