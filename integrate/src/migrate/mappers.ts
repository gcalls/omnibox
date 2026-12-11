// Mapper từng collection cũ (§10.4) – chỉ thêm sau khi người dùng duyệt ánh xạ.
//   P1 user-service: agent_ (duyệt 2026-12-10)
import type { Doc, Store } from "../db/store.ts";
import { type Mapped, registerMapper } from "./run.ts";

/** collection theo tổng đài: <prefix><idCallcenter> */
const byPrefix = (prefix: string) => async (legacy: Store) =>
  (await legacy.listCollections()).filter((n) => n.startsWith(prefix) && n.length > prefix.length);

/** giữ nguyên tên/kiểu trường cũ trong v1 (trừ _id và các trường đã đưa vào _m) */
export function legacyV1(doc: Doc, omit: string[] = []): Record<string, unknown> {
  const v1: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc)) if (k !== "_id" && !omit.includes(k)) v1[k] = v;
  return v1;
}

/** nguồn gốc → _m.origin.legacy (§10.2, chốt 2026-12-10: không để trong v1 để payload giống nhau giữa các tổng đài) */
export const legacyRef = (doc: Doc, db: string, coll: string) => ({
  db,
  collection: coll,
  _id: String(doc._id),
});

// ---------------------------------------------------------------- P1 · user-service.agent_<cc> → <cc>_config kind agent
// _id giữ nguyên (= idUser), deleted → _m.isArchived, mọi trường khác giữ nguyên trong v1.
// Bỏ idSip: SIP account là credential của integrator, lấy qua integrator sau khi login (§10.12, chốt 2026-12-10).
// Bỏ qua agent "mồ côi" (_id không có trong access-service.user) – chốt 2026-12-10, đã xoá 147 doc khỏi omnibox.
let validUsers: Set<string> | undefined;
registerMapper({
  source: "user-service.agent_",
  collections: byPrefix("agent_"),
  async prepare(db) {
    validUsers = new Set((await db("access-service").coll("user").find({})).map((u) => String(u._id)));
  },
  map(doc, coll): Mapped[] {
    if (validUsers && !validUsers.has(String(doc._id))) return [];
    const tenant = coll.slice("agent_".length);
    return [{
      type: "config",
      tenant,
      kind: "agent",
      key: String(doc._id),
      _id: String(doc._id),
      data: legacyV1(doc, ["deleted", "idSip"]),
      legacy: legacyRef(doc, "user-service", coll),
      archived: doc.deleted === true,
      createdAt: typeof doc.createdAt === "number" ? doc.createdAt : undefined,
    }];
  },
  // dry-run: _id agent có khớp user trong access-service.user không
  async verify(db) {
    const users = db("access-service").coll("user");
    let match = 0, miss = 0, otherTenant = 0;
    for (const coll of await byPrefix("agent_")(db("user-service"))) {
      const tenant = coll.slice("agent_".length);
      for (const a of await db("user-service").coll(coll).find({})) {
        const u = await users.findOne({ _id: a._id });
        if (!u) miss++;
        else if (u.idCallcenter !== undefined && u.idCallcenter !== tenant) otherTenant++;
        else match++;
      }
    }
    return { agentIdMatchesUser: match, agentWithoutUser: miss, userInOtherTenant: otherTenant };
  },
});

// ---------------------------------------------------------------- P1 · role_<cc>, team_<cc> → <cc>_config kind role / team
// (duyệt 2026-12-10) cùng quy tắc agent: _id giữ nguyên, deleted → _m.isArchived, trường khác giữ nguyên trong v1.
for (const [prefix, kind] of [["role_", "role"], ["team_", "team"]] as const) {
  registerMapper({
    source: `user-service.${prefix}`,
    collections: byPrefix(prefix),
    map(doc, coll): Mapped[] {
      return [{
        type: "config",
        tenant: coll.slice(prefix.length),
        kind,
        key: String(doc._id),
        _id: String(doc._id),
        data: legacyV1(doc, ["deleted"]),
        legacy: legacyRef(doc, "user-service", coll),
        archived: doc.deleted === true,
        createdAt: typeof doc.createdAt === "number" ? doc.createdAt : undefined,
      }];
    },
  });
}

// ---------------------------------------------------------------- P1 · agentLogs_<cc> → giao dịch kind agentLog
// (2026-12-11) chỉ ghi thêm vào <cc>_<timeNumber>: _id giữ nguyên, at = createdAt gốc; bỏ _v, deleted (luôn false),
// updatedAt. Bỏ log của agent không có user (agent "mồ côi" đã xoá). Logic xoá/gộp cũ bỏ – gộp khi đọc.
const AGENT_STATUS = ["online", "offline", "dnd", "break", "silent"];
let logRep: Record<string, number> = {};
const logInc = (k: string, n = 1) => (logRep[k] = (logRep[k] ?? 0) + n);
registerMapper({
  source: "user-service.agentLogs_",
  collections: byPrefix("agentLogs_"),
  async prepare(db) {
    logRep = {};
    validUsers = new Set((await db("access-service").coll("user").find({})).map((u) => String(u._id)));
  },
  map(doc, coll): Mapped[] {
    const tenant = coll.slice("agentLogs_".length);
    if (doc.deleted === true) return logInc("bỏ: đã xoá"), [];
    if (validUsers && !validUsers.has(String(doc.idAgent))) return logInc("bỏ: agent không có user"), [];
    const at = Number(doc.createdAt);
    if (!AGENT_STATUS.includes(String(doc.status))) logInc("⚠ status lạ");
    const month = Number.isFinite(at) ? new Date(at).toISOString().slice(0, 7) : "?";
    logInc(`tháng ${month}`);
    return [{
      type: "tx",
      tenant,
      kind: "agentLog",
      _id: String(doc._id),
      at,
      data: {
        idAgent: String(doc.idAgent),
        status: String(doc.status),
        device: doc.device == null ? null : String(doc.device),
        note: typeof doc.note === "string" && doc.note ? doc.note : null,
      },
      legacy: legacyRef(doc, "user-service", coll),
    }];
  },
  report: () => ({ ...logRep }),
});
