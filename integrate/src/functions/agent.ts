// P1 · agent / role / team (user-service.{agent_,role_,team_}<cc> → <cc>_config) – duyệt 2026-12-10.
//   agentGet  { idAgent }                      → agent theo dạng cũ
//   agentList { idTeam?, includeArchived? }    ↔ GET mobile.gcalls.co/agents/all
//   roleGet { idRole } · roleList {}             ↔ role trong /session
//   teamGet { idTeam } · teamList {}
//   directoryRebuild {}  (POST)                → ghi lại bản chiếu <t>_config/directory trên Firestore
import { register } from "../router.ts";
import type { Envelope } from "../db/envelope.ts";
import type { Filter, Store } from "../db/store.ts";
import { configColl } from "../db/naming.ts";
import type { Projector } from "../firebase.ts";

/** đưa envelope về đúng dạng document cũ để so I/O: _id + trường v1 (bỏ legacy) + deleted */
export function toLegacy(d: Envelope) {
  const { legacy: _l, ...v1 } = (d.v1 ?? {}) as Record<string, unknown>;
  return { _id: d._id, ...v1, deleted: d._m.isArchived };
}

export async function listKind(
  store: Store,
  tenant: string,
  kind: string,
  q: { idTeam?: string; includeArchived?: boolean } = {},
) {
  const f: Filter = { "_m.kind": kind };
  if (!q.includeArchived) f["_m.isArchived"] = false;
  if (q.idTeam) f["v1.idTeam"] = q.idTeam;
  return (await store.coll(configColl(tenant)).find(f, { sort: { "_m.key": 1 } })) as Envelope[];
}

export const listAgents = (
  store: Store,
  tenant: string,
  q: { idTeam?: string; includeArchived?: boolean } = {},
) => listKind(store, tenant, "agent", q);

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
  const roles = (await listKind(store, tenant, "role")).map((d) => {
    const v = d.v1 as Record<string, unknown>;
    return { idRole: d._id, name: v.name ?? null, roleLevel: v.roleLevel ?? null };
  });
  const teams = (await listKind(store, tenant, "team")).map((d) => {
    const v = d.v1 as Record<string, unknown>;
    return { idTeam: d._id, name: v.name ?? null, leaders: v.leaders ?? [] };
  });
  await p.set(`${tenant}_config/directory`, {
    _m: { tenant, kind: "directory", updatedAt: Date.now() },
    agents,
    roles,
    teams,
  });
  return { agents: agents.length, roles: roles.length, teams: teams.length };
}

/** Get + List cho một kind cấu hình, trả dạng cũ */
function registerGetList(kind: string, getName: string, listName: string, idParam: string, notFound: string) {
  register("mongodb", getName, {
    method: "GET",
    async handler({ store, tenant, params }) {
      const d = (await store.coll(configColl(tenant)).findOne({
        "_m.kind": kind,
        "_m.key": String(params[idParam] ?? ""),
      })) as
        | Envelope
        | null;
      if (!d) throw new Error(notFound);
      return toLegacy(d);
    },
  });
  register("mongodb", listName, {
    method: "GET",
    async handler({ store, tenant, params }) {
      const all = params.includeArchived === "true" || params.includeArchived === true;
      return (await listKind(store, tenant, kind, { includeArchived: all })).map(toLegacy);
    },
  });
}
registerGetList("role", "roleGet", "roleList", "idRole", "Role not found");
registerGetList("team", "teamGet", "teamList", "idTeam", "Team not found");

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
    return toLegacy(d);
  },
});

register("mongodb", "agentList", {
  method: "GET",
  async handler({ store, tenant, params }) {
    const docs = await listAgents(store, tenant, {
      idTeam: params.idTeam ? String(params.idTeam) : undefined,
      includeArchived: params.includeArchived === "true" || params.includeArchived === true,
    });
    return docs.map(toLegacy);
  },
});

register("mongodb", "directoryRebuild", {
  method: "POST",
  async handler({ store, tenant, projector }) {
    return await projectDirectory(projector(), store, tenant);
  },
});
