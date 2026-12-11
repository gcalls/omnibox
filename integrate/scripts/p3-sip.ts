// SIP domain dùng >1 websocket – chi tiết (domain, websocket, máy nhánh) CHỈ ghi /tmp/private/sip-multi-ws.md
// (artifact riêng, giữ 1 ngày); log CI chỉ in số đếm. Không đọc/ghi mật khẩu.
//   deno run -A --env-file=.env scripts/p3-sip.ts
import { MongoClient } from "mongodb";

type D = Record<string, unknown>;
const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-sip" });
const month = (v: unknown) => (typeof v === "number" ? new Date(v).toISOString().slice(0, 10) : "?");
try {
  const us = client.db("user-service");
  const colls = (await us.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  const out = [
    "# SIP domain dùng nhiều websocket",
    "",
    "| Tenant | Domain | Websocket | Proxy | Số account | Máy nhánh | Agent gán | Tạo (sớm–muộn) | Sửa gần nhất |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  let n = 0;
  for (const c of colls.filter((x) => x.startsWith("sipAccount_")).sort()) {
    const t = c.slice(11);
    const sips = (await us.collection(c).find({ deleted: { $ne: true } }, { projection: { password: 0 } })
      .toArray()) as D[];
    const agents = colls.includes(`agent_${t}`)
      ? (await us.collection(`agent_${t}`).find({ deleted: { $ne: true }, idSip: { $exists: true } })
        .toArray()) as D[]
      : [];
    const byDomain = new Map<string, D[]>();
    for (const s of sips) {
      const d = String(s.domain ?? "").trim().toLowerCase();
      byDomain.set(d, [...(byDomain.get(d) ?? []), s]);
    }
    for (const [domain, list] of byDomain) {
      const byWs = new Map<string, D[]>();
      for (const s of list) {
        const w = String(s.websocket ?? "").trim().toLowerCase().replace(/^wss?:\/\//, "");
        byWs.set(w, [...(byWs.get(w) ?? []), s]);
      }
      if (byWs.size < 2) continue;
      n++;
      for (const [ws, l] of [...byWs].sort((a, b) => b[1].length - a[1].length)) {
        const ids = new Set(l.map((s) => String(s._id)));
        const created = l.map((s) => Number(s.createdAt)).filter(Number.isFinite).sort();
        const updated = l.map((s) => Number(s.updatedAt)).filter(Number.isFinite).sort();
        out.push(
          `| ${t} | ${domain} | ${ws} | ${
            [...new Set(l.map((s) => String(s.proxy ?? "")))].join(", ")
          } | ${l.length} | ${
            l.map((s) => String(s.extension)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
              .join(", ")
          } | ${agents.filter((a) => ids.has(String(a.idSip))).length} | ${month(created[0])} – ${
            month(created.at(-1))
          } | ${month(updated.at(-1))} |`,
        );
      }
    }
  }
  await Deno.mkdir("/tmp/private", { recursive: true });
  await Deno.writeTextFile("/tmp/private/sip-multi-ws.md", out.join("\n") + "\n");
  console.log(`domain dùng >1 websocket: ${n} → /tmp/private/sip-multi-ws.md (artifact riêng)`);
} finally {
  await client.close();
}
