// Cache RAM theo instance Cloud Run (cấu hình ít đổi – §10.1). Ghi cấu hình thì xoá khoá liên quan.
export class TtlCache<V> {
  private m = new Map<string, { v: V; exp: number }>();
  constructor(private ttlMs: number, private max = 5000, private now = () => Date.now()) {}

  get(k: string): V | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (e.exp < this.now()) {
      this.m.delete(k);
      return undefined;
    }
    return e.v;
  }

  set(k: string, v: V): V {
    if (this.m.size >= this.max) this.m.delete(this.m.keys().next().value!);
    this.m.set(k, { v, exp: this.now() + this.ttlMs });
    return v;
  }

  async getOr(k: string, load: () => Promise<V>): Promise<V> {
    const hit = this.get(k);
    return hit !== undefined ? hit : this.set(k, await load());
  }

  /** xoá mọi khoá bắt đầu bằng prefix */
  invalidate(prefix = ""): void {
    for (const k of [...this.m.keys()]) if (k.startsWith(prefix)) this.m.delete(k);
  }
}
