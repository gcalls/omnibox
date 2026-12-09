// Đăng nhập plug-and-play (§12.4): Firebase Auth (email link mặc định), Keycloak OIDC tuỳ chọn theo tổng đài.
//   GET  /auth/:tenant/options   công khai → { idTenant, methods, providerId } (không có thông tin user)
//   POST /auth/session           Bearer <Firebase ID token>, body { idTenant } → gắn claim tenants, ghi bản chiếu
import { Hono } from "hono";
import type { Store } from "./db/store.ts";
import { configColl } from "./db/naming.ts";
import type { Envelope } from "./db/envelope.ts";
import type { TenantDirectory } from "./tenants.ts";
import type { AuthAdmin, Projector } from "./firebase.ts";
import { authMethods, projectTenant, projectUser, tenantPublic, userPublic } from "./projection.ts";

export interface AuthDeps {
  store: () => Store;
  tenants: () => TenantDirectory;
  auth: () => AuthAdmin;
  projector: () => Projector;
}

const CLAIM_LIMIT = 1000; // byte – giới hạn custom claims của Firebase

export function authRoutes(deps: AuthDeps) {
  const r = new Hono();

  r.get("/:tenant/options", async (c) => {
    const t = await deps.tenants().resolve(c.req.param("tenant"));
    if (!t) return c.json({ ok: false, error: "tenant not found" }, 404);
    const o = tenantPublic(t.doc).auth;
    c.header("Cache-Control", "public, max-age=300");
    return c.json({ ok: true, idTenant: t.idTenant, methods: authMethods(t.doc), providerId: o.providerId });
  });

  r.post("/session", async (c) => {
    const token = (c.req.header("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const body = await c.req.json().catch(() => ({})) as { idTenant?: string };
    if (!token || !body.idTenant) return c.json({ ok: false, error: "cần Bearer token và idTenant" }, 400);

    let decoded;
    try {
      decoded = await deps.auth().verifyIdToken(token);
    } catch {
      return c.json({ ok: false, error: "token không hợp lệ" }, 401);
    }
    if (!decoded.email || !decoded.email_verified) {
      return c.json({ ok: false, error: "email chưa xác minh" }, 403);
    }

    const t = await deps.tenants().get(body.idTenant);
    if (!t) return c.json({ ok: false, error: "tenant not found" }, 404);

    // đăng nhập bằng OIDC (Keycloak) thì provider phải là đúng provider của tổng đài này (chặn realm A vào B)
    const provider = decoded.firebase?.sign_in_provider ?? "";
    if (provider.startsWith("oidc.")) {
      const o = tenantPublic(t.doc).auth;
      if (o.providerId !== provider) {
        return c.json({ ok: false, error: "provider không thuộc tổng đài" }, 403);
      }
    }

    const user = (await deps.store().coll(configColl(t.idTenant)).findOne({
      "_m.kind": "user",
      "_m.isArchived": false,
      "v1.email": decoded.email.toLowerCase(),
    })) as Envelope | null;
    if (!user) return c.json({ ok: false, error: "user không thuộc tổng đài" }, 403);

    const claims = await deps.auth().getClaims(decoded.uid);
    const tenants = { ...(claims.tenants as Record<string, string> | undefined), [t.idTenant]: user._m.key };
    const next = { ...claims, tenants };
    if (new TextEncoder().encode(JSON.stringify(next)).length > CLAIM_LIMIT) {
      return c.json({ ok: false, error: "claim vượt 1000 byte (quá nhiều tổng đài)" }, 409);
    }
    const changed = JSON.stringify(claims.tenants) !== JSON.stringify(tenants);
    if (changed) await deps.auth().setClaims(decoded.uid, next);

    await projectTenant(deps.projector(), t.doc);
    await projectUser(deps.projector(), user);

    return c.json({
      ok: true,
      idTenant: t.idTenant,
      idUser: user._m.key,
      refreshToken: changed, // client gọi getIdToken(true) để nhận claim mới
      tenant: tenantPublic(t.doc),
      user: userPublic(user),
    });
  });

  return r;
}
