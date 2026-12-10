// Lớp lưu trữ tối giản mà integrate cần – MongoStore (Atlas) và MemoryStore (test, không cần Mongo thật).
// Filter chỉ hỗ trợ: so bằng trên đường dẫn có dấu chấm, $ne, $in, $exists.

// deno-lint-ignore no-explicit-any
export type Doc = Record<string, any>;
export type Filter = Record<string, unknown>;

export class DuplicateKeyError extends Error {
  constructor(msg = "duplicate key") {
    super(msg);
    this.name = "DuplicateKeyError";
  }
}

export interface Coll {
  findOne(filter: Filter): Promise<Doc | null>;
  find(filter: Filter, opts?: { limit?: number; sort?: Record<string, 1 | -1> }): Promise<Doc[]>;
  /** ném DuplicateKeyError khi trùng _id hoặc trùng (_m.kind, _m.key) ở collection cấu hình */
  insertOne(doc: Doc): Promise<void>;
  /** bỏ qua bản ghi trùng _id (idempotent), trả số bản ghi thật sự được thêm */
  insertMany(docs: Doc[]): Promise<number>;
  /** thay toàn bộ document khi khớp filter, trả true nếu khớp */
  replaceOne(filter: Filter, doc: Doc): Promise<boolean>;
  count(filter?: Filter): Promise<number>;
}

export interface Store {
  coll(name: string): Coll;
  listCollections(): Promise<string[]>;
  /** index cho collection cấu hình: unique (_m.kind, _m.key) + email user duy nhất khi chưa archive */
  ensureConfigIndexes(name: string): Promise<void>;
  /** index cho collection giao dịch <t>_<timeNumber> */
  ensureTxIndexes(name: string): Promise<void>;
}

export function getPath(doc: Doc, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o == null ? undefined : (o as Doc)[k]), doc);
}

export function matches(doc: Doc, filter: Filter): boolean {
  return Object.entries(filter).every(([path, cond]) => {
    const v = getPath(doc, path);
    if (cond && typeof cond === "object" && !Array.isArray(cond)) {
      const c = cond as Doc;
      if ("$ne" in c) return v !== c.$ne;
      if ("$in" in c) return (c.$in as unknown[]).includes(v);
      if ("$exists" in c) return (v !== undefined) === c.$exists;
    }
    return v === cond;
  });
}

const clone = <T>(x: T): T => structuredClone(x);

class MemoryColl implements Coll {
  constructor(private docs: Map<string, Doc>, private unique: boolean) {}
  findOne(filter: Filter) {
    for (const d of this.docs.values()) if (matches(d, filter)) return Promise.resolve(clone(d));
    return Promise.resolve(null);
  }
  find(filter: Filter, opts: { limit?: number; sort?: Record<string, 1 | -1> } = {}) {
    let out = [...this.docs.values()].filter((d) => matches(d, filter));
    const sort = Object.entries(opts.sort ?? {});
    if (sort.length) {
      out.sort((a, b) => {
        for (const [p, dir] of sort) {
          const x = getPath(a, p) as number, y = getPath(b, p) as number;
          if (x !== y) return (x < y ? -1 : 1) * dir;
        }
        return 0;
      });
    }
    if (opts.limit) out = out.slice(0, opts.limit);
    return Promise.resolve(out.map(clone));
  }
  insertOne(doc: Doc) {
    const id = String(doc._id);
    if (this.docs.has(id)) return Promise.reject(new DuplicateKeyError());
    if (this.unique && doc._m?.kind && doc._m?.key !== undefined) {
      for (const d of this.docs.values()) {
        if (d._m?.kind === doc._m.kind && d._m?.key === doc._m.key) {
          return Promise.reject(new DuplicateKeyError());
        }
      }
    }
    this.docs.set(id, clone(doc));
    return Promise.resolve();
  }
  async insertMany(docs: Doc[]) {
    let n = 0;
    for (const d of docs) {
      try {
        await this.insertOne(d);
        n++;
      } catch (e) {
        if (!(e instanceof DuplicateKeyError)) throw e;
      }
    }
    return n;
  }
  replaceOne(filter: Filter, doc: Doc) {
    for (const [id, d] of this.docs) {
      if (matches(d, filter)) {
        this.docs.set(id, clone({ ...doc, _id: d._id }));
        return Promise.resolve(true);
      }
    }
    return Promise.resolve(false);
  }
  count(filter: Filter = {}) {
    return Promise.resolve([...this.docs.values()].filter((d) => matches(d, filter)).length);
  }
}

export class MemoryStore implements Store {
  readonly data = new Map<string, Map<string, Doc>>();
  coll(name: string): Coll {
    if (!this.data.has(name)) this.data.set(name, new Map());
    return new MemoryColl(this.data.get(name)!, name.endsWith("_config"));
  }
  listCollections() {
    return Promise.resolve([...this.data.keys()].filter((k) => this.data.get(k)!.size > 0).sort());
  }
  ensureConfigIndexes() {
    return Promise.resolve();
  }
  ensureTxIndexes() {
    return Promise.resolve();
  }
}
