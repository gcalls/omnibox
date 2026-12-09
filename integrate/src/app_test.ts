import { strictEqual as assertEquals } from "node:assert";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const env: Record<string, string> = { BASIC_AUTH_USER: "u", BASIC_AUTH_PASS: "p", APP_COMMIT: "abc" };
const fake = { mongoHealth: () => Promise.resolve({ ok: true, ms: 1, databases: ["x"] }) };
const app = createApp(loadConfig((k) => env[k]), fake);

Deno.test("/health công khai", async () => {
  const r = await app.request("/health");
  assertEquals(r.status, 200);
  assertEquals((await r.json()).commit, "abc");
});

Deno.test("/health/mongo cần basic auth", async () => {
  assertEquals((await app.request("/health/mongo")).status, 401);
  const r = await app.request("/health/mongo", { headers: { Authorization: "Basic " + btoa("u:p") } });
  assertEquals(r.status, 200);
});

Deno.test("/health/mongo 503 khi chưa cấu hình basic auth", async () => {
  const a = createApp(loadConfig(() => undefined), fake);
  assertEquals((await a.request("/health/mongo")).status, 503);
});
