// Route adapter (§10.3) – cho admin, thay đổi hàng loạt và so I/O với mobile.gcalls.co:
//   GET  /:idTenant/:idUser/:apiKey/:adapterName/:functionName?…   (đọc)
//   POST /:idTenant/:idUser/:apiKey/:adapterName/:functionName     (ghi, JSON)
//   → { success, result | error }. apiKey có thể gửi qua header X-Api-Key (đặt "-" trong URL).
// Kiểm tra: apiKey khớp kind:callcenter của <idTenant>_config (giữ nguyên GIÁ TRỊ cũ – §10.6 #2)
//          → idUser có trong <idTenant>_config và chưa archive → function có trong registry.
import { Hono } from "hono";
import type { Context } from "hono";
import type { Store } from "./db/store.ts";
import { assertTenant } from "./db/naming.ts";
import { type Envelope, getConfig, type WriteCtx } from "./db/envelope.ts";
import { safeEqual } from "./crypto.ts";
import { TtlCache } from "./cache.ts";
import type { Config } from "./config.ts";
import type { Projector } from "./firebase.ts";

export interface FnCtx {
  store: Store;
  cfg: Config;
  tenant: string;
  user: Envelope;
  params: Record<string, unknown>;
  write: WriteCtx;
  projector: () => Projector;
}

export interface FnDef {
  method: "GET" | "POST";
  handler(ctx: FnCtx): Promise<unknown>;
}

/** adapterName → functionName → định nghĩa. P1+ đăng ký thêm (agentList, roleGet, …). */
export const registry = new Map<string, Map<string, FnDef>>();

export function register(adapter: string, name: string, def: FnDef) {
  if (!registry.has(adapter)) registry.set(adapter, new Map());
  registry.get(adapter)!.set(name, def);
}

/** che apiKey (đoạn thứ 3) trong đường dẫn – dùng cho log và _h[].api */
export function maskPath(path: string): string {
  const seg = path.split("/");
  if (seg.length >= 6 && seg[3]) seg[3] = "***";
  return seg.join("/");
}

const ccCache = new TtlCache<Envelope | null>(60_000);
const userCache = new TtlCache<Envelope | null>(60_000);

export function invalidateAuthCache(tenant: string) {
  ccCache.invalidate(tenant);
  userCache.invalidate(`${tenant}:`);
}

export function adapterRoutes(cfg: Config, store: () => Store, projector: () => Projector) {
  const r = new Hono();

  const handle = async (c: Context) => {
    const { idTenant, idUser, adapterName, functionName } = c.req.param() as Record<string, string>;
    let apiKey = c.req.param("apiKey") ?? "";
    if (apiKey === "-") apiKey = c.req.header("X-Api-Key") ?? "";
    try {
      assertTenant(idTenant);
    } catch {
      return c.json({ success: false, error: "idTenant không hợp lệ" }, 400);
    }
    const fn = registry.get(adapterName)?.get(functionName);
    if (!fn) return c.json({ success: false, error: `không có ${adapterName}/${functionName}` }, 404);
    if (fn.method !== c.req.method) return c.json({ success: false, error: `dùng ${fn.method}` }, 405);

    const s = store();
    const cc = await ccCache.getOr(idTenant, () => getConfig(s, idTenant, "callcenter", idTenant));
    const v = (cc?.v1 ?? {}) as Record<string, unknown>;
    const expected = String(v.apiKey ?? v.apikey ?? "");
    if (!cc || !expected || !apiKey || !safeEqual(apiKey, expected)) {
      return c.json({ success: false, error: "apiKey không hợp lệ" }, 401);
    }
    const user = await userCache.getOr(`${idTenant}:${idUser}`, () => getConfig(s, idTenant, "user", idUser));
    if (!user) return c.json({ success: false, error: "user không thuộc tổng đài hoặc đã archive" }, 403);

    const params = c.req.method === "GET"
      ? Object.fromEntries(new URL(c.req.url).searchParams)
      : await c.req.json().catch(() => ({}));
    try {
      const result = await fn.handler({
        store: s,
        cfg,
        tenant: idTenant,
        user,
        params,
        projector,
        write: {
          env: cfg.mode,
          commit: cfg.commit,
          by: idUser,
          api: `${adapterName}:${functionName}`,
          origin: "api",
          ip: c.req.header("X-Forwarded-For")?.split(",")[0]?.trim(),
          historyMax: cfg.historyMax,
        },
      });
      return c.json({ success: true, result });
    } catch (e) {
      console.error(`${adapterName}/${functionName}`, (e as Error).message);
      return c.json({ success: false, error: (e as Error).message }, 500);
    }
  };

  r.get("/:idTenant/:idUser/:apiKey/:adapterName/:functionName", handle);
  r.post("/:idTenant/:idUser/:apiKey/:adapterName/:functionName", handle);
  return r;
}

// P0: function mẫu để kiểm tra đường đi xác thực
register("mongodb", "ping", {
  method: "GET",
  handler: ({ tenant, user }) => Promise.resolve({ tenant, idUser: user._m.key, rev: user._m.rev }),
});
