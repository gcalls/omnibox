// Agent "mồ côi": agent trong user-service.agent_<cc> mà _id không có trong access-service.user.
//   deno run -A --env-file=.env scripts/orphans.ts            → liệt kê + tìm email (ghi /tmp/private/orphans.csv)
//   deno run -A --env-file=.env scripts/orphans.ts --apply    → xoá các agent đó khỏi database omnibox (<t>_config)
// Email/PII KHÔNG in ra stdout (log CI) – chỉ ghi file CSV, workflow tải lên artifact (giữ 1 ngày).
import { parseArgs } from "node:util";
import { MongoClient } from "mongodb";

const { values: a } = parseArgs({ args: Deno.args, options: { apply: { type: "boolean", default: false } } });
const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-orphans" });
const target = Deno.env.get("MONGO_DB") ?? "omnibox";
const ID_FIELDS = ["_id", "idUser", "userId", "idAgent", "agentId", "user"];
const EMAIL_FIELDS = ["email", "mail", "username", "userName"];

type Orphan = {
  tenant: string;
  _id: string;
  deleted: boolean;
  createdAt?: number;
  emails: Set<string>;
  sources: Set<string>;
};

try {
  const userSvc = client.db("user-service"), access = client.db("access-service");
  const userIds = new Set(
    (await access.collection("user").find({}, { projection: { _id: 1 } }).toArray()).map((u) =>
      String(u._id)
    ),
  );

  const orphans = new Map<string, Orphan>();
  const agentColls = (await userSvc.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
    .filter((n) => n.startsWith("agent_")).sort();
  for (const coll of agentColls) {
    const tenant = coll.slice("agent_".length);
    for (
      const d of await userSvc.collection(coll).find({}, { projection: { _id: 1, deleted: 1, createdAt: 1 } })
        .toArray()
    ) {
      const id = String(d._id);
      if (!userIds.has(id)) {
        orphans.set(id, {
          tenant,
          _id: id,
          deleted: d.deleted === true,
          createdAt: d.createdAt,
          emails: new Set(),
          sources: new Set(),
        });
      }
    }
  }
  const ids = [...orphans.keys()];

  // tìm email ở mọi collection của access-service + user-service theo các trường id thường gặp
  for (const [dbName, db] of [["access-service", access], ["user-service", userSvc]] as const) {
    for (const coll of (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)) {
      for (const f of ID_FIELDS) {
        const proj: Record<string, 1> = { [f]: 1 };
        for (const e of EMAIL_FIELDS) proj[e] = 1;
        // deno-lint-ignore no-explicit-any
        const docs = await db.collection(coll).find({ [f]: { $in: ids } } as any, { projection: proj }).limit(
          5000,
        ).toArray();
        for (const d of docs) {
          const o = orphans.get(String((d as Record<string, unknown>)[f]));
          if (!o) continue;
          for (const e of EMAIL_FIELDS) {
            const v = (d as Record<string, unknown>)[e];
            if (typeof v === "string" && v.includes("@")) {
              o.emails.add(v.trim().toLowerCase());
              o.sources.add(`${dbName}.${coll}.${f}`);
            }
          }
        }
      }
    }
  }

  await Deno.mkdir("/tmp/private", { recursive: true });
  const rows = [["tenant", "idAgent", "deleted", "createdAt", "emails", "sources"].join(",")];
  for (
    const o of [...orphans.values()].sort((x, y) =>
      x.tenant.localeCompare(y.tenant) || x._id.localeCompare(y._id)
    )
  ) {
    rows.push(
      [
        o.tenant,
        o._id,
        o.deleted,
        o.createdAt ? new Date(o.createdAt).toISOString() : "",
        [...o.emails].join(" "),
        [...o.sources].join(" "),
      ].map((x) => `"${String(x).replaceAll('"', '""')}"`).join(","),
    );
  }
  await Deno.writeTextFile("/tmp/private/orphans.csv", rows.join("\n") + "\n");

  const byTenant: Record<string, { total: number; archived: number; withEmail: number }> = {};
  for (const o of orphans.values()) {
    const t = byTenant[o.tenant] ??= { total: 0, archived: 0, withEmail: 0 };
    t.total++;
    if (o.deleted) t.archived++;
    if (o.emails.size) t.withEmail++;
  }
  const out = ["| Tổng đài | Agent mồ côi | Đã archive | Tìm được email |", "|---|---|---|---|"];
  for (const [t, s] of Object.entries(byTenant).sort()) {
    out.push(`| \`${t}\` | ${s.total} | ${s.archived} | ${s.withEmail} |`);
  }
  out.push(
    `| **Tổng** | **${orphans.size}** | ${[...orphans.values()].filter((o) => o.deleted).length} | ${
      [...orphans.values()].filter((o) => o.emails.size).length
    } |`,
  );

  if (a.apply) {
    let deleted = 0;
    for (const [tenant] of Object.entries(byTenant)) {
      const list = [...orphans.values()].filter((o) => o.tenant === tenant).map((o) => o._id);
      const c = client.db(target).collection(`${tenant}_config`);
      // deno-lint-ignore no-explicit-any
      deleted += (await c.deleteMany({ "_m.kind": "agent", _id: { $in: list } } as any)).deletedCount;
      const at = Date.now();
      await c.insertOne({
        _id: crypto.randomUUID(),
        _m: {
          kind: "migration",
          tenant,
          key: `prune-orphan-agents@${at}`,
          env: Deno.env.get("APP_MODE") ?? "dev",
          origin: { by: "migration", service: "integrate", commit: "orphans" },
          isArchived: false,
          rev: 1,
          createdAt: at,
          updatedAt: at,
          ver: ["v1"],
        },
        v1: {
          source: "user-service.agent_",
          action: "delete-orphans",
          count: list.length,
          reason: "agent _id không có trong access-service.user",
        },
        _h: [{ at, op: "create", api: "migration:prune-orphans", by: "system" }],
        // deno-lint-ignore no-explicit-any
      } as any);
    }
    out.push("", `Đã xoá ${deleted} agent khỏi \`${target}\`.`);
  }
  console.log(out.join("\n"));
} finally {
  await client.close();
}
