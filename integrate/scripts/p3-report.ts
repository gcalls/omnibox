// P3 (a) – báo cáo third-party-service theo TỪNG BỘ TÍCH HỢP (§10.1a, §10.4) để người dùng chốt:
// đưa vào global_config kind template (dùng lại) hay viết endpoints thẳng trong integrator (tuỳ biến riêng).
// CHỈ in tên + số đếm + dấu vân tay (hash) – không in url/host/fields/token/giá trị.
//   deno run -A --env-file=.env scripts/p3-report.ts
import { MongoClient } from "mongodb";

const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-report" });

async function fp(x: unknown): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x)));
  return [...new Uint8Array(d)].slice(0, 4).map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** dấu vân tay hình dạng endpoint: method + path (bỏ host, thay số/uuid/:param) + khoá tham số + vị trí */
function endpointShape(e: Record<string, unknown>) {
  let path = "";
  try {
    path = new URL(String(e.url ?? "").replace(/\{|\}/g, "")).pathname;
  } catch {
    path = String(e.url ?? "").replace(/^https?:\/\/[^/]+/, "");
  }
  path = path.replace(/\/[0-9a-f-]{8,}|\/\d+/gi, "/#").replace(/:[A-Za-z_]+/g, ":p");
  const params = Object.entries((e.parameters ?? {}) as Record<string, unknown>).map(([k, v]) => `${k}@${v}`)
    .sort();
  return { method: e.method, path, params };
}
const alive = (d: Record<string, unknown>) => d.deleted !== true;

try {
  const tp = client.db("third-party-service"),
    us = client.db("user-service"),
    ac = client.db("access-service");
  const tenants = new Set(
    (await us.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).filter((n) =>
      n.startsWith("agent_")
    )
      .map((n) => n.slice(6)),
  );
  const ccIds = new Set(
    (await ac.collection("callcenter").find({}, { projection: { _id: 1 } }).toArray()).map((c) =>
      String(c._id)
    ),
  );
  const templates = await tp.collection("template").find({}).toArray();
  const endpoints = await tp.collection("endpoint").find({}).toArray();
  const integrators = await tp.collection("integrator").find({}).toArray();
  const tplById = new Map(templates.map((t) => [String(t._id), t]));
  const out: string[] = [];

  // ---------- 1. template
  out.push(`## 1. template (${templates.length}) – bộ API dùng chung`, "");
  out.push(
    "| Template | type | endpoint (idTemplate) | integrator dùng | tổng đài | tổng đài ngoài 26 | ghi chú |",
    "|---|---|---|---|---|---|---|",
  );
  for (const t of templates.sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
    const id = String(t._id);
    const eps = endpoints.filter((e) => String(e.idTemplate ?? "") === id && alive(e));
    const ints = integrators.filter((i) => String(i.idTemplate ?? "") === id && alive(i));
    const ts = new Set(ints.map((i) => String(i.idCallcenter)));
    const outside = [...ts].filter((x) => !tenants.has(x)).length;
    const note = [
      t.deleted === true ? "đã xoá" : "",
      !ints.length ? "không ai dùng" : "",
      !eps.length ? "không có endpoint" : "",
    ]
      .filter(Boolean).join(", ");
    out.push(
      `| \`${t.name}\` | ${
        t.type ?? ""
      } | ${eps.length} | ${ints.length} | ${ts.size} | ${outside} | ${note} |`,
    );
  }

  // ---------- 2. integrator có idTemplate nhưng template không tồn tại
  const broken = integrators.filter((i) => i.idTemplate && !tplById.has(String(i.idTemplate)));
  out.push("", `## 2. integrator trỏ tới template không tồn tại: ${broken.length}`, "");

  // ---------- 3. integrator kiểu cũ (không idTemplate) theo tên `integrator`
  const legacy = integrators.filter((i) => !i.idTemplate);
  const groups = new Map<string, typeof legacy>();
  for (const i of legacy) {
    const k = String(i.integrator ?? i.templateName ?? "(không tên)").toLowerCase();
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(i);
  }
  out.push(`## 3. integrator kiểu cũ – không idTemplate (${legacy.length}) + endpoint kiểu cũ cùng tên`, "");
  out.push(
    "| Nhóm (`integrator`) | integrator | tổng đài | trùng tên template? | endpoint kiểu cũ | tên endpoint | endpoint giống nhau giữa tổng đài |",
    "|---|---|---|---|---|---|---|",
  );
  const tplNames = new Set(templates.map((t) => String(t.name).toLowerCase()));
  for (const [k, list] of [...groups.entries()].sort()) {
    const eps = endpoints.filter((e) =>
      !e.idTemplate && String(e.integrator ?? "").toLowerCase() === k && alive(e)
    );
    const byName = new Map<string, Set<string>>();
    for (const e of eps) {
      const n = String(e.name);
      if (!byName.has(n)) byName.set(n, new Set());
      byName.get(n)!.add(await fp(endpointShape(e)));
    }
    const same = [...byName.values()].filter((s) => s.size === 1).length;
    out.push(
      `| \`${k}\` | ${list.length} | ${new Set(list.map((i) => String(i.idCallcenter))).size} | ${
        tplNames.has(k) ? "có" : "không"
      } | ${eps.length} | ${[...byName.keys()].sort().join(", ") || "–"} | ${
        byName.size ? `${same}/${byName.size} tên chỉ có 1 dạng` : "–"
      } |`,
    );
  }

  // ---------- 4. endpoint kiểu cũ không khớp nhóm integrator nào
  const legacyEp = endpoints.filter((e) => !e.idTemplate);
  const lone = legacyEp.filter((e) => !groups.has(String(e.integrator ?? "").toLowerCase()));
  out.push(
    "",
    `## 4. endpoint không idTemplate: ${legacyEp.length} (không khớp nhóm integrator nào: ${lone.length})`,
  );
  if (lone.length) {
    const c = new Map<string, number>();
    for (const e of lone) {
      c.set(String(e.integrator ?? "(trống)"), (c.get(String(e.integrator ?? "(trống)")) ?? 0) + 1);
    }
    out.push("", ...[...c.entries()].map(([k, n]) => `- \`${k}\`: ${n}`));
  }

  // ---------- 5. collection nhà cung cấp + clickToCall
  out.push(
    "",
    "## 5. collection theo nhà cung cấp",
    "",
    "| Collection | doc | đã xoá | tổng đài | tổng đài ngoài 26 | tổng đài không có trong access-service.callcenter |",
    "|---|---|---|---|---|---|",
  );
  for (const c of ["hubspot", "nhanh", "vietguy", "sapo", "mio", "nexmo", "fpt", "clickToCall"]) {
    const docs = await tp.collection(c).find({}, { projection: { idCallcenter: 1, deleted: 1 } }).toArray();
    const ts = new Set(docs.filter(alive).map((d) => String(d.idCallcenter)));
    out.push(
      `| \`${c}\` | ${docs.length} | ${docs.filter((d) => !alive(d)).length} | ${ts.size} | ${
        [...ts].filter((x) => !tenants.has(x)).length
      } | ${[...ts].filter((x) => !ccIds.has(x)).length} |`,
    );
  }

  // ---------- 6. integrator theo tổng đài ngoài 26 / không có callcenter
  const orphan = integrators.filter((i) => alive(i) && !tenants.has(String(i.idCallcenter)));
  out.push(
    "",
    `## 6. integrator thuộc tổng đài ngoài 26 tổng đài đã chuyển: ${orphan.length}` +
      ` (không có trong access-service.callcenter: ${
        orphan.filter((i) => !ccIds.has(String(i.idCallcenter))).length
      })`,
  );
  console.log(out.join("\n"));
} finally {
  await client.close();
}
