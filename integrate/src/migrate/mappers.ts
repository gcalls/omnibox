// Mapper từng collection cũ (§10.4) – chỉ thêm sau khi người dùng duyệt ánh xạ.
//   P1 user-service: agent_ (duyệt 2026-12-10)
import type { Doc, Store } from "../db/store.ts";
import { type Mapped, registerMapper } from "./run.ts";

/** collection theo tổng đài: <prefix><idCallcenter> */
const byPrefix = (prefix: string) => async (legacy: Store) =>
  (await legacy.listCollections()).filter((n) => n.startsWith(prefix) && n.length > prefix.length);

/** giữ nguyên tên/kiểu trường cũ trong v1 (trừ các trường đã đưa vào _m) + v1.legacy */
export function legacyV1(doc: Doc, db: string, coll: string, omit: string[] = []): Record<string, unknown> {
  const v1: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc)) if (k !== "_id" && !omit.includes(k)) v1[k] = v;
  v1.legacy = { db, collection: coll, _id: String(doc._id) };
  return v1;
}

// ---------------------------------------------------------------- P1 · user-service.agent_<cc> → <cc>_config kind agent
// _id giữ nguyên (= idUser), deleted → _m.isArchived, mọi trường khác giữ nguyên trong v1.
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
      data: legacyV1(doc, "user-service", coll, ["deleted"]),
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
        data: legacyV1(doc, "user-service", coll, ["deleted"]),
        archived: doc.deleted === true,
        createdAt: typeof doc.createdAt === "number" ? doc.createdAt : undefined,
      }];
    },
  });
}
