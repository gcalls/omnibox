// P3 (b) – kế hoạch template / connector / integrator theo quy tắc chốt 2026-12-10 (note.md §10.12):
//   endpoint  = host + endpointFormat   (format = METHOD + path?query, biến chuẩn hoá thành {x})
//   template  = tập endpoint cùng bên thứ ba (nhận theo domain API), so định dạng không tính host
//   connector = mọi tính năng cùng host API trong 1 tenant; mỗi bộ fields khác nhau = 1 account
//   integrator= 1 "mặc định"/tenant, member = agent hợp lệ
// CHỈ in tên, số đếm, host mẫu (chưa thay biến), hash – không in giá trị fields/token/host đã thay biến.
//   deno run -A --env-file=.env scripts/p3-plan.ts
import { MongoClient } from "mongodb";

const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-plan" });
type D = Record<string, unknown>;
const alive = (d: D) => d.deleted !== true;
async function h(x: unknown, n = 4) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x)));
  return [...new Uint8Array(d)].slice(0, n).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const norm = (s: string) =>
  s.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, "{$1}").replace(/\{\s*([\w.-]+)\s*\}/g, "{$1}")
    .replace(/(^|[/=&?.])[:]([A-Za-z_][\w]*)/g, "$1{$2}");

/** tách url → host mẫu + đường dẫn mẫu */
function splitUrl(raw: string) {
  const u = norm(raw.trim());
  const m = u.match(/^(https?:\/\/[^/?#]+)(.*)$/i) ?? u.match(/^(\{[\w.-]+\}[^/?#]*)(.*)$/);
  const host = (m ? m[1] : "").toLowerCase();
  let path = m ? m[2] : u;
  path = path.replace(/\/\d+(?=\/|\?|$)/g, "/{id}").replace(/\/[0-9a-f]{16,}(?=\/|\?|$)/gi, "/{id}") || "/";
  return { host, path };
}
function brandOf(host: string, fallback: string) {
  const bare = host.replace(/^https?:\/\//, "").replace(/:\d+$/, "");
  const fixed = bare.slice(bare.lastIndexOf("}") + 1).replace(/^[.-]/, "");
  const labels = fixed.split(".").filter(Boolean);
  if (labels.length < 2) return fallback;
  const sld = ["com", "net", "org", "edu", "gov"].includes(labels[labels.length - 2]) && labels.length >= 3
    ? labels[labels.length - 3]
    : labels[labels.length - 2];
  const map: Record<string, string> = {
    hubapi: "hubspot",
    zohoapis: "zoho",
    force: "salesforce",
    zohocloud: "zoho",
  };
  return map[sld] ?? sld;
}
async function formatOf(e: D) {
  const { path } = splitUrl(String(e.url ?? ""));
  const params = Object.entries((e.parameters ?? {}) as D).map(([k, v]) => `${k}@${v}`).sort();
  const hp = e.hardParams && typeof e.hardParams === "object"
    ? Object.entries(e.hardParams as D).map(([k, v]) =>
      `${k}:${Object.keys((v ?? {}) as D).sort().join(",")}`
    ).sort()
    : typeof e.hardParams === "string" && e.hardParams
    ? ["<string>"]
    : [];
  const resp = e.response && typeof e.response === "object" ? Object.keys(e.response as D).sort() : [];
  const method = String(e.method ?? "GET").toUpperCase();
  return { method, path, fp: await h({ method, path, params, hp, resp }) };
}
const NON_SECRET = /^(host|domain|crmUrl|url|portalId|tenant|tenant_id|region|storeId|idShop)$/;

try {
  const tp = client.db("third-party-service"),
    us = client.db("user-service"),
    ac = client.db("access-service");
  const validUsers = new Set(
    (await ac.collection("user").find({}, { projection: { _id: 1 } }).toArray()).map((u) => String(u._id)),
  );
  const tenants = new Map<string, number>();
  for (const c of await us.listCollections({}, { nameOnly: true }).toArray()) {
    if (!c.name.startsWith("agent_") || c.name.length <= 6) continue;
    const agents = await us.collection(c.name).find({}, { projection: { _id: 1, deleted: 1 } }).toArray();
    tenants.set(c.name.slice(6), agents.filter((a) => alive(a) && validUsers.has(String(a._id))).length);
  }
  const templates = await tp.collection("template").find({}).toArray() as D[];
  const tplById = new Map(templates.map((t) => [String(t._id), t]));
  const eps = (await tp.collection("endpoint").find({}).toArray() as D[]).filter(alive);
  const ints = (await tp.collection("integrator").find({}).toArray() as D[]).filter(alive);

  // ---------- endpoint → (host mẫu, format, brand)
  type E = { e: D; host: string; method: string; path: string; fp: string; brand: string; oldTpl: string };
  const E = new Map<string, E>();
  for (const e of eps) {
    const t = e.idTemplate ? tplById.get(String(e.idTemplate)) : undefined;
    const oldTpl = t ? String(t.name) : String(e.integrator ?? "?");
    const { host } = splitUrl(String(e.url ?? ""));
    const f = await formatOf(e);
    E.set(String(e._id), { e, host, ...f, brand: host ? brandOf(host, oldTpl) : oldTpl, oldTpl });
  }

  // ---------- template = brand → các format
  const tplMap = new Map<string, { formats: Map<string, E>; oldNames: Set<string>; hosts: Set<string> }>();
  for (const x of E.values()) {
    if (!tplMap.has(x.brand)) {
      tplMap.set(x.brand, { formats: new Map(), oldNames: new Set(), hosts: new Set() });
    }
    const t = tplMap.get(x.brand)!;
    if (!t.formats.has(x.fp)) t.formats.set(x.fp, x);
    t.oldNames.add(x.oldTpl);
    t.hosts.add(x.host || "(không host)");
  }

  // ---------- connector = (tenant, host API đã thay biến không bí mật)
  type C = {
    tenant: string;
    hostTpl: string;
    hostKey: string;
    brand: string;
    endpoints: Map<string, E>;
    accounts: Set<string>;
    oldInts: Set<string>;
    whitelist: Set<string>;
    pending: number;
  };
  const conns = new Map<string, C>();
  const uiOnly: { tenant: string; name: string; whitelist: string }[] = [];
  let outside = 0;
  for (const i of ints) {
    const t = String(i.idCallcenter ?? "");
    if (!tenants.has(t)) {
      outside++;
      continue;
    }
    const fields = (i.fields ?? {}) as D;
    const pub: D = { ...Object.fromEntries(Object.entries(fields).filter(([k]) => NON_SECRET.test(k))) };
    const mine = i.idTemplate
      ? [...E.values()].filter((x) => String(x.e.idTemplate ?? "") === String(i.idTemplate))
      : i.integrator
      ? [...E.values()].filter((x) => !x.e.idTemplate && x.e.integrator === i.integrator)
      : [];
    const acc = await h({ fields, token: i.token ?? null, gt: i.get_token_fields ?? null });
    const oldName = i.idTemplate
      ? String(tplById.get(String(i.idTemplate))?.name ?? "?")
      : String(i.integrator ?? i._id);
    if (!mine.length) {
      uiOnly.push({ tenant: t, name: oldName, whitelist: i.host ? await h(i.host, 3) : "-" });
      continue;
    }
    for (const x of mine) {
      const resolved = x.host.replace(/\{([\w.-]+)\}/g, (m, k) => (pub[k] ? String(pub[k]) : m));
      const key = `${t}|${resolved}`;
      if (!conns.has(key)) {
        conns.set(key, {
          tenant: t,
          hostTpl: x.host || "(không host)",
          hostKey: await h(resolved, 3),
          brand: x.brand,
          endpoints: new Map(),
          accounts: new Set(),
          oldInts: new Set(),
          whitelist: new Set(),
          pending: 0,
        });
      }
      const c = conns.get(key)!;
      if (!c.endpoints.has(x.fp)) {
        c.endpoints.set(x.fp, x);
        if (/api\.gcalls\.co/i.test(x.host)) c.pending++;
      }
      c.accounts.add(acc);
      c.oldInts.add(String(i._id));
      if (i.host) c.whitelist.add(String(i.host));
    }
  }

  // ---------- tên endpoint trùng trong 1 connector (khác format)
  const clashes: string[] = [];
  for (const c of conns.values()) {
    const byName = new Map<string, E[]>();
    for (const x of c.endpoints.values()) {
      byName.set(String(x.e.name), [...(byName.get(String(x.e.name)) ?? []), x]);
    }
    for (const [n, list] of byName) {
      if (list.length > 1) {
        clashes.push(
          `| ${c.tenant} | ${c.brand} | \`${n}\` | ${
            list.map((x) => `${x.method} \`${x.path}\``).join("<br>")
          } |`,
        );
      }
    }
  }

  const out: string[] = [];
  // 1. template
  const tplRows = [...tplMap].sort(([a], [b]) => a.localeCompare(b));
  out.push(`## 1. Template theo định dạng endpoint (${tplRows.length})`, "");
  out.push(
    "| Template (brand) | host mẫu | số endpoint (format) | connector dùng | tenant | tên template/nhóm cũ | gcallsce ⏸ |",
    "|---|---|---|---|---|---|---|",
  );
  for (const [brand, t] of tplRows) {
    const cs = [...conns.values()].filter((c) => c.brand === brand);
    out.push(
      `| \`${brand}\` | ${
        [...t.hosts].map((x) => `\`${x}\``).join(", ")
      } | ${t.formats.size} | ${cs.length} | ${new Set(cs.map((c) => c.tenant)).size} | ${
        [...t.oldNames].sort().join(", ")
      } | ${[...t.hosts].some((x) => /api\.gcalls\.co/.test(x)) ? "⏸" : ""} |`,
    );
  }
  out.push("", "### Endpoint của từng template (METHOD + format)", "");
  for (const [brand, t] of tplRows) {
    out.push(
      `- **${brand}**: ` +
        [...t.formats.values()].map((x) => `\`${x.e.name}\` ${x.method} \`${x.path}\``).sort().join(" · "),
    );
  }

  // 2. connector
  const cRows = [...conns.values()].sort((a, b) =>
    `${a.tenant}|${a.brand}`.localeCompare(`${b.tenant}|${b.brand}`)
  );
  out.push(
    "",
    `## 2. Connector theo (tenant, host API) (${cRows.length}) + connector chỉ có UI (${uiOnly.length})`,
    "",
  );
  out.push(
    "| Tenant | Connector (brand) | host mẫu | hash host | endpoint | account | integrator cũ gộp | whitelist (host cũ) | gcallsce ⏸ |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (const c of cRows) {
    out.push(
      `| ${c.tenant} | ${c.brand} | \`${c.hostTpl}\` | ${c.hostKey} | ${c.endpoints.size} | ${c.accounts.size} | ${c.oldInts.size} | ${c.whitelist.size} | ${
        c.pending || ""
      } |`,
    );
  }
  out.push("", "Connector chỉ có UI (integrator cũ không có endpoint – template mang tên khách hàng):", "");
  out.push("| Tenant | tên cũ | whitelist (hash) |", "|---|---|---|");
  for (const u of uiOnly.sort((a, b) => `${a.tenant}${a.name}`.localeCompare(`${b.tenant}${b.name}`))) {
    out.push(`| ${u.tenant} | ${u.name} | ${u.whitelist} |`);
  }

  // 3. integrator
  out.push("", `## 3. Integrator mặc định theo tenant (${tenants.size})`, "");
  out.push(
    "| Tenant | member (agent hợp lệ) | connector | connector UI | endpoint | account |",
    "|---|---|---|---|---|---|",
  );
  for (const [t, m] of [...tenants].sort(([a], [b]) => a.localeCompare(b))) {
    const cs = cRows.filter((c) => c.tenant === t);
    out.push(
      `| ${t} | ${m} | ${cs.length} | ${uiOnly.filter((u) => u.tenant === t).length} | ${
        cs.reduce((s, c) => s + c.endpoints.size, 0)
      } | ${cs.reduce((s, c) => s + c.accounts.size, 0)} |`,
    );
  }

  // 4. trùng tên
  out.push(
    "",
    `## 4. Trùng tên endpoint khác định dạng trong cùng connector (${clashes.length}) – cần giữ 1 hoặc đổi tên theo chức năng`,
    "",
  );
  out.push("| Tenant | Connector | tên | các định dạng |", "|---|---|---|---|", ...clashes);
  out.push(
    "",
    `Integrator ngoài 26 tenant: ${outside}. Collection nhà cung cấp (hubspot/nhanh/vietguy/sapo/mio/nexmo/fpt) chưa tính – không có endpoint (engine trong m-integrate-service).`,
  );
  console.log(out.join("\n"));
} finally {
  await client.close();
}
