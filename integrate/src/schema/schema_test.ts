import { ok, strictEqual as is } from "node:assert";
import { bucketOf, DB_VERSION, SCHEMAS, validate } from "./registry.ts";

const LOCK = new URL("./lock.json", import.meta.url);

async function hash(o: unknown): Promise<string> {
  const canon = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(canon)
      : x && typeof x === "object"
      ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon((x as Record<string, unknown>)[k])]))
      : x;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(canon(o))));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

Deno.test("schema lock: đổi jsonSchema thì phải tăng version (cập nhật lock.json)", async () => {
  const lock = JSON.parse(await Deno.readTextFile(LOCK)) as Record<string, string>;
  const problems: string[] = [];
  for (const s of Object.values(SCHEMAS)) {
    const id = `${s.kind}@${s.version}${s.kind === "dbVersion" ? "#schema" : ""}`,
      h = await hash(s.jsonSchema);
    if (!lock[id]) problems.push(`thiếu ${id} trong lock.json → thêm "${id}": "${h}"`);
    else if (lock[id] !== h) {
      problems.push(`${id}: schema đã đổi nhưng version chưa tăng (MAJOR/MINOR/PATCH)`);
    }
    ok(s.changelog.some((c) => c.version === s.version), `${id}: thiếu changelog`);
  }
  if (!lock[`dbVersion@${DB_VERSION}`]) problems.push(`thiếu dbVersion@${DB_VERSION} trong lock.json`);
  if (problems.length) throw new Error(problems.join("\n"));
});

Deno.test("validate + bucketOf", () => {
  is(validate({ role: "r", accessPermission: ["x"] }, SCHEMAS.agent.jsonSchema).length, 0);
  ok(validate({ role: 1 }, SCHEMAS.agent.jsonSchema)[0].includes("cần string"));
  ok(validate({ name: "x", foo: 1 }, SCHEMAS.role.jsonSchema)[0].includes("trường lạ"));
  ok(validate({}, SCHEMAS.team.jsonSchema)[0].includes("bắt buộc"));
  const b = bucketOf("t0_tzZm7F", "agent", "u1");
  is(b, bucketOf("t0_tzZm7F", "agent", "u1"));
  ok(b >= 0 && b < 1024);
});
