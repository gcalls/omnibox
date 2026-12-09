// Bản chiếu cấu hình cho client (§12.2, §12.3): sau mỗi lần ghi cấu hình, integrate ghi sẵn doc Firestore
// để call.gcalls.co đọc trực tiếp. Chỉ trường công khai – không bao giờ chiếu apiKey, fields (bí mật), _h.
import type { Envelope } from "./db/envelope.ts";
import type { Projector } from "./firebase.ts";

const PRIVATE = new Set(["apiKey", "apikey", "fields", "password", "secret", "token", "hapikey", "pwd"]);

/** bỏ đệ quy các trường bí mật */
export function publicView(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(publicView);
  if (v && typeof v === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (!PRIVATE.has(k)) out[k] = publicView(x);
    return out;
  }
  return v;
}

const meta = (d: Envelope) => ({ tenant: d._m.tenant, kind: d._m.kind, key: d._m.key, rev: d._m.rev });

export function tenantPublic(cc: Envelope) {
  const v = (cc.v1 ?? {}) as Record<string, unknown>;
  const oidc = ((v.auth as Record<string, unknown> | undefined)?.oidc ?? {}) as Record<string, unknown>;
  return {
    idTenant: cc._m.tenant,
    name: v.name ?? cc._m.tenant,
    auth: { methods: authMethods(cc), providerId: oidc.enabled ? oidc.providerId ?? null : null },
  };
}

/** email link luôn có; Keycloak (OIDC) chỉ khi bật và có providerId (§12.4 – plug-and-play) */
export function authMethods(cc: Envelope): string[] {
  const oidc = (((cc.v1 ?? {}) as Record<string, unknown>).auth as Record<string, unknown> | undefined)
    ?.oidc as
      | Record<string, unknown>
      | undefined;
  return oidc?.enabled && typeof oidc.providerId === "string" ? ["emailLink", "oidc"] : ["emailLink"];
}

export function userPublic(u: Envelope) {
  return { idUser: u._m.key, ...(publicView(u.v1) as Record<string, unknown>) };
}

export async function projectTenant(p: Projector, cc: Envelope) {
  await p.set(`${cc._m.tenant}_config/tenant`, { _m: meta(cc), ...tenantPublic(cc) });
}

export async function projectUser(p: Projector, u: Envelope) {
  await p.set(`${u._m.tenant}_config/user_${u._m.key}`, { _m: meta(u), ...userPublic(u) });
}
