// P1 · agent (user-service.agent_<cc> → <cc>_config kind agent) – duyệt 2026-12-10.
//   agentGet  { idAgent }                      → agent theo dạng cũ
//   agentList { idTeam?, includeArchived? }    ↔ GET mobile.gcalls.co/agents/all
//   directoryRebuild {}  (POST)                → ghi lại bản chiếu <t>_config/directory trên Firestore
import { register } from "../router.ts";
import type { Envelope } from "../db/envelope.ts";
import type { Filter, Store } from "../db/store.ts";
import { configColl } from "../db/naming.ts";
import type { Projector } from "../firebase.ts";

/** đưa envelope về đúng dạng document cũ để so I/O: _id + trường v1 (bỏ legacy) + deleted */
export function agentLegacy(d: Envelope) {
  const { legacy: _l, ...v1 } = (d.v1 ?? {}) as Record<string, unknown>;
  return { _id: d._id, ...v1, deleted: d._m.isArchived };
}

export async function listAgents(
  store: Store,
  tenant: string,
  q: { idTeam?: string; includeArchived?: boolean } = {},
) {
  const f: Filter = { "_m.kind": "agent" };
  if (!q.includeArchived) f["_m.isArchived"] = false;
  if (q.idTeam) f["v1.idTeam"] = q.idTeam;
  return (await store.coll(configColl(tenant)).find(f, { sort: { "_m.key": 1 } })) as Envelope[];
}

/** bản chiếu danh sách agent cho call.gcalls.co (không notes, không legacy) */
export async function projectDirectory(p: Projector, store: Store, tenant: string) {
  const agents = (await listAgents(store, tenant)).map((d) => {
    const v = d.v1 as Record<string, unknown>;
    return {
      idAgent: d._id,
      role: v.role ?? null,
      idTeam: v.idTeam ?? null,
      idSip: v.idSip ?? null,
      isLeader: v.isLeader ?? false,
    };
  });
  await p.set(`${tenant}_config/directory`, {
    _m: { tenant, kind: "directory", updatedAt: Date.now() },
    agents,
  });
  return agents.length;
}

register("mongodb", "agentGet", {
  method: "GET",
  async handler({ store, tenant, params }) {
    const d = (await store.coll(configColl(tenant)).findOne({
      "_m.kind": "agent",
      "_m.key": String(params.idAgent ?? ""),
    })) as
      | Envelope
      | null;
    if (!d) throw new Error("Agent not found");
    return agentLegacy(d);
  },
});

register("mongodb", "agentList", {
  method: "GET",
  async handler({ store, tenant, params }) {
    const docs = await listAgents(store, tenant, {
      idTeam: params.idTeam ? String(params.idTeam) : undefined,
      includeArchived: params.includeArchived === "true" || params.includeArchived === true,
    });
    return docs.map(agentLegacy);
  },
});

register("mongodb", "directoryRebuild", {
  method: "POST",
  async handler({ store, tenant, projector }) {
    return { agents: await projectDirectory(projector(), store, tenant) };
  },
});
