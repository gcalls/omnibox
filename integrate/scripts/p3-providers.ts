// P3 (c) – so collection nhà cung cấp (thế hệ 1: route cứng trong m-integrate-service) với integrator (thế hệ 2:
// template/endpoint) cùng tenant + cùng bên thứ ba → nguyên nhân dị bản.
// CHỈ in tên trường, thời điểm (tháng), số đếm, và so khớp giá trị qua HMAC(ENCRYPTION_KEY) – không in giá trị bí mật.
//   deno run -A --env-file=.env scripts/p3-providers.ts
import { MongoClient } from "mongodb";

const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-providers" });
type D = Record<string, unknown>;
const raw = Uint8Array.from(atob(Deno.env.get("ENCRYPTION_KEY") ?? ""), (c) => c.charCodeAt(0));
const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
const mac = async (v: unknown) =>
  [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(v).trim())))]
    .slice(0, 4).map((b) => b.toString(16).padStart(2, "0")).join("");
const month = (v: unknown) => {
  const t = typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;
  return isNaN(t) ? "?" : new Date(t).toISOString().slice(0, 7);
};
const PUBLIC =
  /^(brand|from|account|tenant|activated|checkIncoming|color|delay|extension|destination|portalId|scope)$/;
// tên trường thế hệ 1 → các tên tương ứng có thể gặp trong integrator.fields (thế hệ 2)
const ALIAS: Record<string, string[]> = {
  u: ["u", "username"],
  account: ["u", "username", "account"],
  pwd: ["pwd", "password"],
  password: ["pwd", "password"],
  from: ["from", "Brandname", "BrandName"],
  brand: ["from", "Brandname", "BrandName"],
  apikey: ["api_key", "apikey", "api-key", "ApiKey"],
  apisecret: ["api_secret", "apisecret"],
  hapikey: ["hapikey"],
  access_token: ["access_token", "Authorization"],
  refresh_token: ["refresh_token", "refreshToken"],
  client_id: ["client_id"],
  client_secret: ["client_secret"],
  token: ["x-sapo-access-token", "token", "access_token"],
  tenant: ["tenant", "domain"],
  apiUsername: ["apiUsername"],
  secretKey: ["secretKey", "secret"],
  secure_secret: ["secure_secret", "secure_token"],
};
// bên thứ ba tương ứng: tên template cũ / tên nhóm `integrator` cũ
const MATCH: Record<string, RegExp> = {
  vietguy: /^vietguy/i,
  fpt: /^fpt/i,
  hubspot: /^hubspot/i,
  sapo: /sapo/i,
  nhanh: /^nhanh/i,
  nexmo: /^nexmo/i,
  mio: /^mio/i,
};

try {
  const tp = client.db("third-party-service");
  const tpls = new Map(
    (await tp.collection("template").find({}).toArray()).map((t) => [String(t._id), String(t.name)]),
  );
  const ints = (await tp.collection("integrator").find({}).toArray() as D[]).filter((i) =>
    i.deleted !== true
  );
  const out: string[] = ["## Collection nhà cung cấp (thế hệ 1) so với integrator (thế hệ 2)", ""];
  out.push(
    "| Collection | doc | Tenant | tạo / sửa | trường (🔒 = bí mật) | giá trị công khai | integrator cùng bên (tạo) | so khớp từng trường | kết luận |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (const coll of Object.keys(MATCH)) {
    const docs = (await tp.collection(coll).find({}).toArray() as D[]).filter((d) => d.deleted !== true);
    for (const d of docs) {
      const t = String(d.idCallcenter ?? "");
      const fields = Object.keys(d).filter((k) =>
        !["_id", "_v", "idCallcenter", "createdAt", "updatedAt", "deleted"].includes(k)
      );
      const pub = fields.filter((k) => PUBLIC.test(k)).map((k) => `${k}=${JSON.stringify(d[k])}`).join(", ");
      const mates = ints.filter((i) =>
        String(i.idCallcenter) === t &&
        MATCH[coll].test(i.idTemplate ? tpls.get(String(i.idTemplate)) ?? "" : String(i.integrator ?? ""))
      );
      const cmp: string[] = [];
      let eq = 0, ne = 0, miss = 0;
      for (const m of mates) {
        const f: D = { ...(m.fields as D ?? {}), ...(m.token ? { token: m.token } : {}) };
        const parts: string[] = [];
        for (const k of fields) {
          const names = ALIAS[k] ?? [k];
          const other = names.find((n) => f[n] !== undefined && f[n] !== "");
          if (!other) {
            parts.push(`${k}:–`);
            miss++;
            continue;
          }
          const a = await mac(d[k]), b = await mac(f[other]);
          // Authorization "Bearer x" / "Basic x" so với giá trị trần
          const b2 = typeof f[other] === "string"
            ? await mac(String(f[other]).replace(/^(Bearer|Basic)\s+/i, ""))
            : b;
          const same = a === b || a === b2;
          parts.push(`${k}${other !== k ? `↔${other}` : ""}:${same ? "=" : "≠"}`);
          same ? eq++ : ne++;
        }
        cmp.push(`#${String(m._id).slice(-4)} ${parts.join(" ")}`);
      }
      const verdict = !mates.length
        ? "chỉ có ở thế hệ 1"
        : ne === 0 && eq > 0
        ? "trùng (cùng credential)"
        : eq > 0 && ne > 0
        ? "lệch một phần"
        : eq === 0 && ne > 0
        ? "khác credential"
        : "không so được (khác tên trường)";
      out.push(
        `| ${coll} | ${String(d._id).slice(-4)} | ${t} | ${month(d.createdAt)} / ${month(d.updatedAt)} | ${
          fields.map((k) => (PUBLIC.test(k) ? k : `🔒${k}`)).join(", ")
        } | ${pub || "–"} | ${
          mates.map((m) => `#${String(m._id).slice(-4)} (${month(m.createdAt)})`).join(", ") || "–"
        } | ${cmp.join("<br>") || "–"} | ${verdict} |`,
      );
    }
  }
  out.push(
    "",
    "Ký hiệu: `=` cùng giá trị · `≠` khác · `–` integrator không có trường tương ứng. So khớp bằng HMAC, không in giá trị.",
  );
  console.log(out.join("\n"));
} finally {
  await client.close();
}
