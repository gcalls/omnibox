// Smoke: BASE_URL/health (công khai) + BASE_URL/health/mongo (Basic auth, ping Mongo Atlas).
//   BASE_URL=… BASIC_AUTH_USER=… BASIC_AUTH_PASS=… EXPECT_COMMIT=… deno run --allow-net --allow-env scripts/smoke.ts
const base = (Deno.env.get("BASE_URL") ?? "http://localhost:8080").replace(/\/$/, "");
const user = Deno.env.get("BASIC_AUTH_USER") ?? "";
const pass = Deno.env.get("BASIC_AUTH_PASS") ?? "";
const expect = Deno.env.get("EXPECT_COMMIT");
const skipMongo = Deno.env.get("SKIP_MONGO") === "1";

async function poll(path: string, init: RequestInit = {}, tries = 20) {
  let last = "";
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(base + path, init);
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) return j;
      last = `${r.status} ${JSON.stringify(j)}`;
    } catch (e) {
      last = (e as Error).message;
    }
    await new Promise((s) => setTimeout(s, 3000));
  }
  throw new Error(`${path} FAIL: ${last}`);
}

const h = await poll("/health");
if (expect && h.commit !== expect) throw new Error(`commit ${h.commit} ≠ ${expect}`);
console.log("✔ /health", JSON.stringify(h));

const noAuth = await fetch(base + "/health/mongo");
await noAuth.body?.cancel();
if (noAuth.status !== 401) throw new Error(`/health/mongo không auth phải 401, nhận ${noAuth.status}`);
console.log("✔ /health/mongo không auth → 401");

if (!skipMongo) {
  const m = await poll(
    "/health/mongo",
    { headers: { Authorization: "Basic " + btoa(`${user}:${pass}`) } },
    5,
  );
  console.log(`✔ /health/mongo ${m.ms}ms, ${m.databases?.length ?? 0} database`);
}
