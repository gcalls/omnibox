// P3 (d) – sức khoẻ endpoint / connector / tenant trước khi chuyển (chốt 2026-12-10):
//   T1 tài liệu hãng · T2 host còn sống (DNS + HTTPS, KHÔNG gửi credential)
//   T4 dấu vết trên Atlas (agent.activeAt, agentLogs_, integrator.updatedAt). Lịch sử cuộc gọi: chạy local (backup).
//   KHÔNG gọi endpoint bằng credential của khách (T3 chưa duyệt).
// Chỉ in host mẫu, hash host đã thay biến, mã trạng thái, tháng, số đếm.
//   deno run -A --env-file=.env scripts/p3-health.ts
import { MongoClient } from "mongodb";
import { alive, brandOf, type D, formatOf, h, NON_SECRET, splitUrl } from "./p3_lib.ts";

const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-health" });
const INVIS = /[​-‍﻿]/g;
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

/** T1 – "dead" = chắc chắn không chạy · "eol" = hết hỗ trợ, có thể vẫn chạy → cần nâng cấp */
function t1(brand: string, path: string, e: D, creds: Set<string>): ["dead" | "eol", string] | null {
  if (/pipedrive/.test(brand)) {
    if (/\/persons\/find/.test(path)) return ["dead", "pipedrive /persons/find đã gỡ"];
    if (/^\/(api\/)?v1\/(persons|deals|activities)(\/|\?|$)/.test(path)) {
      return ["eol", "pipedrive v1 hết hỗ trợ 2026-08-01 → v2"];
    }
  }
  if (/hubspot/.test(brand)) {
    const p = Object.keys((e.parameters ?? {}) as D);
    const oauth = ["Authorization", "access_token", "refresh_token"].some((k) => creds.has(k));
    if ((p.includes("hapikey") || /hapikey/.test(String(e.url))) && creds.has("hapikey") && !oauth) {
      return ["dead", "hubspot chỉ có hapikey (ngừng 2022-11-30)"];
    }
  }
  return null;
}

/** T2 – host còn sống (không credential) */
const t2cache = new Map<string, string>();
async function t2(host0: string): Promise<string> {
  const host = host0.replace(INVIS, "").trim();
  if (!host) return "n/a";
  if (/\{/.test(host)) return "chưa thay biến";
  if (t2cache.has(host)) return t2cache.get(host)!;
  let r: string;
  try {
    const u = new URL(host);
    let dns = true;
    try {
      await Deno.resolveDns(u.hostname, "A");
    } catch {
      try {
        await Deno.resolveDns(u.hostname, "CNAME");
      } catch {
        dns = false;
      }
    }
    if (!dns) r = "DNS lỗi";
    else {
      let res: Response;
      try {
        res = await fetch(`${u.origin}/`, {
          method: "HEAD",
          redirect: "manual",
          signal: AbortSignal.timeout(15000),
        });
      } catch {
        res = await fetch(`${u.origin}/`, {
          method: "GET",
          redirect: "manual",
          signal: AbortSignal.timeout(15000),
        });
      }
      await res.body?.cancel();
      r = `HTTP ${res.status}`;
    }
  } catch (e) {
    const m = String((e as Error)?.name ?? e);
    r = /Timeout|Abort/.test(m) ? "timeout" : "kết nối/TLS lỗi";
  }
  t2cache.set(host, r);
  return r;
}
const hostAlive = (s: string) => s === "n/a" || s === "chưa thay biến" || s.startsWith("HTTP");

type C = {
  tenant: string;
  brand: string;
  hostTpl: string;
  hostKey: string;
  eps: Map<string, { e: D; path: string }>;
  creds: Set<string>;
  t2: string;
  updated: number;
  ints: Set<string>;
};

try {
  const tp = client.db("third-party-service"),
    us = client.db("user-service"),
    ac = client.db("access-service");
  const validUsers = new Set(
    (await ac.collection("user").find({}, { projection: { _id: 1 } }).toArray()).map((u) => String(u._id)),
  );
  const tenants = new Map<string, { members: number; lastActive: number; lastLog: number; logs: number }>();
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
      const { host } = splitUrl(String(e.url ?? "").replace(INVIS, ""));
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
          creds: new Set(),
          t2: await t2(resolved),
          updated: 0,
          ints: new Set(),
        });
      }
      const c = conns.get(key)!;
      const f = await formatOf(e);
      if (!c.eps.has(f.fp)) c.eps.set(f.fp, { e, path: f.path });
      for (const k of Object.keys((i.fields ?? {}) as D)) c.creds.add(k);
      c.ints.add(String(i._id));
      c.updated = Math.max(c.updated, ts(i.updatedAt) ?? ts(i.createdAt) ?? 0);
    }
  }

  const out: string[] = [
    "## A. Connector – T1 (tài liệu hãng) + T2 (host, gọi từ runner GitHub ở nước ngoài)",
    "",
  ];
  out.push(
    "| Tenant | Connector | host mẫu | hash | T2 host | endpoint | T1 chết | T1 hết hỗ trợ | còn chạy | integrator sửa cuối | kết luận |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
  );
  const rows = [...conns.values()].sort((a, b) =>
    `${a.tenant}|${a.brand}`.localeCompare(`${b.tenant}|${b.brand}`)
  );
  const reasons = new Map<string, number>();
  const liveOf = new Map<C, number>();
  for (const c of rows) {
    const cls = [...c.eps.values()].map((x) => t1(c.brand, x.path, x.e, c.creds));
    for (const r of cls) if (r) reasons.set(r[1], (reasons.get(r[1]) ?? 0) + 1);
    const dead = cls.filter((r) => r?.[0] === "dead").length,
      eol = cls.filter((r) => r?.[0] === "eol").length;
    const live = hostAlive(c.t2) ? c.eps.size - dead : 0;
    liveOf.set(c, live);
    const verdict = live === 0
      ? (c.t2 === "timeout" || c.t2.includes("TLS")
        ? "❓ không trả lời từ nước ngoài – kiểm tra lại từ VN"
        : "❌ bỏ connector")
      : dead
      ? "⚠ bỏ endpoint chết"
      : eol
      ? "⚠ nâng cấp endpoint hết hỗ trợ"
      : "✅";
    out.push(
      `| ${c.tenant} | ${c.brand} | \`${c.hostTpl}\` | ${c.hostKey} | ${c.t2} | ${c.eps.size} | ${dead} | ${eol} | ${live} | ${
        month(c.updated)
      } | ${verdict} |`,
    );
  }
  out.push("", "### Integrator cũ của connector ❌ (để loại khi chuyển)", "");
  for (
    const c of rows.filter((c) => (liveOf.get(c) ?? 0) === 0 && !(c.t2 === "timeout" || c.t2.includes("TLS")))
  ) {
    out.push(`- ${c.tenant} · ${c.brand} · ${c.hostKey} · ${[...c.ints].join(", ")}`);
  }
  out.push("", "Lý do T1: " + ([...reasons].map(([k, v]) => `${k} ×${v}`).join(" · ") || "không có"));

  out.push(
    "",
    "## B. Tenant – connector còn chạy + dấu vết agent trên Atlas (T4 tạm, chưa có lịch sử cuộc gọi)",
    "",
  );
  out.push(
    "| Tenant | member | connector còn chạy / tổng | agent.activeAt mới nhất | agentLogs (số / mới nhất) | gợi ý |",
    "|---|---|---|---|---|---|",
  );
  for (const [t, v] of [...tenants].sort(([a], [b]) => a.localeCompare(b))) {
    const cs = rows.filter((c) => c.tenant === t);
    const live = cs.filter((c) => (liveOf.get(c) ?? 0) > 0).length;
    const last = Math.max(v.lastActive, v.lastLog);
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
