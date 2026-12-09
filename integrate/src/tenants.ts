// Bảng RAM tên tổng đài → idTenant (§10.1, §12.4): dựng từ `kind: callcenter` của mọi <idTenant>_config,
// không cần bảng tra chung trong DB. Làm mới định kỳ; tổng đài mới/đổi tên → gọi refresh().
import type { Store } from "./db/store.ts";
import { parseColl } from "./db/naming.ts";
import type { Envelope } from "./db/envelope.ts";

export interface TenantInfo {
  idTenant: string;
  doc: Envelope;
}

export class TenantDirectory {
  private byName = new Map<string, string>();
  private byId = new Map<string, TenantInfo>();
  private loadedAt = 0;
  private loading?: Promise<void>;

  constructor(private store: Store, private ttlMs = 5 * 60_000, private now = () => Date.now()) {}

  /** các tên dùng để đăng nhập: idTenant, v1.name, v1.realm, v1.domain (không phân biệt hoa thường) */
  static names(doc: Envelope): string[] {
    const v = (doc.v1 ?? {}) as Record<string, unknown>;
    return [doc._m.tenant, v.name, v.realm, v.domain]
      .filter((x): x is string => typeof x === "string" && x.length > 0)
      .map((x) => x.trim().toLowerCase());
  }

  async refresh(): Promise<void> {
    const byName = new Map<string, string>(), byId = new Map<string, TenantInfo>();
    for (const name of await this.store.listCollections()) {
      const p = parseColl(name);
      if (!p || p.suffix !== "config" || p.tenant === "global") continue;
      const doc =
        (await this.store.coll(name).findOne({ "_m.kind": "callcenter", "_m.isArchived": false })) as
          | Envelope
          | null;
      if (!doc) continue;
      byId.set(p.tenant, { idTenant: p.tenant, doc });
      for (const n of TenantDirectory.names(doc)) if (!byName.has(n)) byName.set(n, p.tenant);
    }
    this.byName = byName;
    this.byId = byId;
    this.loadedAt = this.now();
  }

  private async fresh(): Promise<void> {
    if (this.loadedAt && this.now() - this.loadedAt < this.ttlMs) return;
    this.loading ??= this.refresh().finally(() => (this.loading = undefined));
    await this.loading;
  }

  async resolve(name: string): Promise<TenantInfo | null> {
    await this.fresh();
    const id = this.byName.get(name.trim().toLowerCase());
    return id ? this.byId.get(id) ?? null : null;
  }

  async get(idTenant: string): Promise<TenantInfo | null> {
    await this.fresh();
    return this.byId.get(idTenant) ?? null;
  }

  async list(): Promise<string[]> {
    await this.fresh();
    return [...this.byId.keys()].sort();
  }
}
