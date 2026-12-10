// P3 (d) – sức khoẻ endpoint / connector / tenant trước khi chuyển (chốt 2026-12-10):
//   T1 tài liệu hãng (endpoint bị khai tử) · T2 host còn sống (DNS + HTTPS, KHÔNG gửi credential)
//   T4 dấu vết trên Atlas (agent.activeAt, agentLogs_, integrator.updatedAt). Lịch sử cuộc gọi: chạy local (backup).
//   KHÔNG gọi endpoint bằng credential của khách (T3 chưa duyệt).
// Chỉ in host mẫu, hash host đã thay biến, mã trạng thái, tháng, số đếm.
//   deno run -A --env-file=.env scripts/p3-health.ts
import { MongoClient } from "mongodb";
import { alive, brandOf, type D, formatOf, h, NON_SECRET, splitUrl } from "./p3_lib.ts";

const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-health" });
const month = (t: number | undefined) => (t && t > 0 ? new Date(t).toISOString().slice(0, 7) : "–");
const ts = (v: unknown): number | undefined => {
  if (typeof v === "number") return v < 1e12 ? v * 1000 : v;
  if (typeof v === "string") {
    if (/^[0-9a-f]{24}$/i.test(v)) return parseInt(v.slice(0, 8), 16) * 1000;
    const p = Date.parse(v);
    return isNaN(p) ? undefined : p;
  }
  if (v instanceof Date) return v.getTime();
  if (v && typeof v === "object" && "getTimestamp" in v) {
    return (v as { getTimestamp(): Date }).getTimestamp().getTime();
  }
  return undefined;
};

// T1 – khai tử theo tài liệu hãng (nguồn ghi trong note.md §10.12)
function t1(brand: string, _method: string, path: string, e: D): string | null {
  if (/pipedrive/.test(brand)) {
    if (/\/persons\/find/.test(path)) return "pipedrive /persons/find (đã gỡ)";
    if (/^\/(api\/)?v1\/(persons|deals|activities)(\/|\?|$)/.test(path)) {
      return "pipedrive v1 ngừng hỗ trợ 2026-08-01";
    }
  }
  if (/hubspot/.test(brand)) {
    const p = Object.keys((e.parameters ?? {}) as D);
    if (p.includes("hapikey") || /hapikey/.test(String(e.url))) return "hubspot hapikey ngừng 2022-11-30";
  }
  return null;
}

// T2 – host còn sống (không credential)
const t2cache = new Map<string, string>();
async function t2(host: string): Promise<string> {
  if (!host) return "n/a";
  if (/\{/.test(host)) return "chưa thay biến";
  if (t2cache.has(host)) return t2cache.get(host)!;
  let r: string;
  try {
    const u = new URL(host);
    try {
      await Deno.resolveDns(u.hostname, "A");
    } catch {
      try {
        await Deno.resolveDns(u.hostname, "CNAME");
      } catch {
        t2cache.set(host, "DNS lỗi");
        return "DNS lỗi";
      }
    }
    const res = await fetch(`${u.origin}/`, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
    });
    await res.body?.cancel();
    r = `HTTP ${res.status}`;
  } catch (e) {
    const m = String((e as Error)?.name ?? e);
    r = /Timeout|Abort/.test(m) ? "timeout" : "kết nối/TLS lỗi";
  }
  t2cache.set(host, r);
  return r;
}
const hostAlive = (s: string) => s === "n/a" || s === "chưa thay biến" || s.startsWith("HTTP");

try {
  const tp = client.db("third-party-service"),
    us = client.db("user-service"),
    ac = client.db("access-service");
  const validUsers = new Set(
    (await ac.collection("user").find({}, { projection: { _id: 1 } }).toArray()).map((u) => String(u._id)),
  );
  const tenants = new Map<string, { members: number; lastActive?: number; lastLog?: number; logs: number }>();
  const colls = (await us.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  for (const c of colls.filter((n) => n.startsWith("agent_") && n.length > 6)) {
    const t = c.slice(6);
    const agents = await us.collection(c).find({}).toArray() as D[];
    const ok = agents.filter((a) => alive(a) && validUsers.has(String(a._id)));
    const lastActive = Math.max(0, ...agents.map((a) => ts(a.activeAt) ?? 0));
    let lastLog = 0, logs = 0;
    if (colls.includes(`agentLogs_${t}`)) {
      const ls = await us.collection(`agentLogs_${t}`).find({}).toArray() as D[];
      logs = ls.length;
      lastLog = Math.max(0, ...ls.map((l) => ts(l.createdAt) ?? ts(l.updatedAt) ?? ts(l._id) ?? 0));
    }
    tenants.set(t, { members: ok.length, lastActive, lastLog, logs });
  }
  const tpl = new Map(
    (await tp.collection("template").find({}).toArray() as D[]).map((t) => [String(t._id), t]),
  );
  const eps = (await tp.collection("endpoint").find({}).toArray() as D[]).filter(alive);
  const ints = (await tp.collection("integrator").find({}).toArray() as D[]).filter(alive);

  type C = {
    tenant: string;
    brand: string;
    hostTpl: string;
    hostKey: string;
    eps: Map<string, { dead: string | null }>;
    t2: string;
    updated: number;
  };
  const conns = new Map<string, C>();
  for (const i of ints) {
    const t = String(i.idCallcenter ?? "");
    if (!tenants.has(t)) continue;
    const pub = Object.fromEntries(Object.entries((i.fields ?? {}) as D).filter(([k]) => NON_SECRET.test(k)));
    const mine = i.idTemplate
      ? eps.filter((e) => String(e.idTemplate ?? "") === String(i.idTemplate))
      : i.integrator
      ? eps.filter((e) => !e.idTemplate && e.integrator === i.integrator)
      : [];
    const oldName = i.idTemplate
      ? String(tpl.get(String(i.idTemplate))?.name ?? "?")
      : String(i.integrator ?? "?");
    for (const e of mine) {
      const { host } = splitUrl(String(e.url ?? ""));
      const resolved = host.replace(/\{([\w.-]+)\}/g, (m, k) => (pub[k] ? String(pub[k]) : m));
      const brand = host ? brandOf(host, oldName) : oldName;
      const key = `${t}|${resolved}`;
      if (!conns.has(key)) {
        conns.set(key, {
          tenant: t,
          brand,
          hostTpl: host || "(không host)",
          hostKey: await h(resolved, 3),
          eps: new Map(),
          t2: await t2(resolved),
          updated: 0,
        });
      }
      const c = conns.get(key)!;
      const f = await formatOf(e);
      if (!c.eps.has(f.fp)) c.eps.set(f.fp, { dead: t1(brand, f.method, f.path, e) });
      c.updated = Math.max(c.updated, ts(i.updatedAt) ?? ts(i.createdAt) ?? 0);
    }
  }

  const out: string[] = ["## A. Connector – T1 (khai tử) + T2 (host)", ""];
  out.push(
    "| Tenant | Connector | host mẫu | hash | T2 host | endpoint | chết theo T1 | còn sống | integrator sửa cuối | kết luận |",
    "|---|---|---|---|---|---|---|---|---|---|",
  );
  const rows = [...conns.values()].sort((a, b) =>
    `${a.tenant}|${a.brand}`.localeCompare(`${b.tenant}|${b.brand}`)
  );
  const reasons = new Map<string, number>();
  for (const c of rows) {
    const dead1 = [...c.eps.values()].filter((x) => x.dead);
    for (const x of dead1) reasons.set(x.dead!, (reasons.get(x.dead!) ?? 0) + 1);
    const liveCount = hostAlive(c.t2) ? c.eps.size - dead1.length : 0;
    out.push(
      `| ${c.tenant} | ${c.brand} | \`${c.hostTpl}\` | ${c.hostKey} | ${c.t2} | ${c.eps.size} | ${dead1.length} | ${liveCount} | ${
        month(c.updated)
      } | ${liveCount === 0 ? "❌ bỏ connector" : dead1.length ? "⚠ bỏ endpoint chết" : "✅"} |`,
    );
  }
  out.push("", "Lý do T1: " + ([...reasons].map(([k, v]) => `${k} ×${v}`).join(" · ") || "không có"));

  out.push(
    "",
    "## B. Tenant – connector còn sống + dấu vết agent trên Atlas (T4 tạm, chưa có lịch sử cuộc gọi)",
    "",
  );
  out.push(
    "| Tenant | member | connector sống / tổng | agent.activeAt mới nhất | agentLogs (số / mới nhất) | gợi ý |",
    "|---|---|---|---|---|---|",
  );
  for (const [t, v] of [...tenants].sort(([a], [b]) => a.localeCompare(b))) {
    const cs = rows.filter((c) => c.tenant === t);
    const live = cs.filter((c) => hostAlive(c.t2) && [...c.eps.values()].some((x) => !x.dead)).length;
    const last = Math.max(v.lastActive ?? 0, v.lastLog ?? 0);
    out.push(
      `| ${t} | ${v.members} | ${live} / ${cs.length} | ${month(v.lastActive)} | ${v.logs} / ${
        month(v.lastLog)
      } | ${
        cs.length && live === 0
          ? "❌ mọi connector chết → chờ lịch sử cuộc gọi"
          : !cs.length
          ? "không có connector API"
          : "giữ"
      }${last && Date.now() - last > 365 * 864e5 ? " · ⚠ không hoạt động > 12 tháng" : ""} |`,
    );
  }
  console.log(out.join("\n"));
} finally {
  await client.close();
}
