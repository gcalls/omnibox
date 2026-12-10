import type { Collection, Db, Document } from "mongodb";
import { type Coll, type Doc, DuplicateKeyError, type Filter, type Store } from "./store.ts";

const isDup = (e: unknown) => (e as { code?: number })?.code === 11000;

/** ngưỡng log thao tác chậm (ms) – §10.10 */
export const SLOW_MS = Number(Deno.env.get("MONGO_SLOW_MS") ?? 100);

/** hình dạng filter: giữ khoá + toán tử, thay giá trị bằng "?" (không lộ dữ liệu) */
export function shape(x: unknown): unknown {
  if (Array.isArray(x)) return x.length ? [shape(x[0])] : [];
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shape(v)]));
  return "?";
}

async function timed<T>(op: string, coll: string, filter: unknown, run: () => Promise<T>): Promise<T> {
  const t0 = performance.now();
  try {
    return await run();
  } finally {
    const ms = Math.round(performance.now() - t0);
    if (ms >= SLOW_MS) console.warn(JSON.stringify({ slowMongo: op, coll, filter: shape(filter), ms }));
  }
}

class MongoColl implements Coll {
  constructor(private c: Collection<Document>) {}
  findOne(filter: Filter) {
    return timed(
      "findOne",
      this.c.collectionName,
      filter,
      () => this.c.findOne(filter) as Promise<Doc | null>,
    );
  }
  find(filter: Filter, opts: { limit?: number; sort?: Record<string, 1 | -1> } = {}) {
    return timed("find", this.c.collectionName, { filter, sort: opts.sort }, () => {
      let cur = this.c.find(filter);
      if (opts.sort) cur = cur.sort(opts.sort);
      if (opts.limit) cur = cur.limit(opts.limit);
      return cur.toArray() as Promise<Doc[]>;
    });
  }
  async insertOne(doc: Doc) {
    try {
      await this.c.insertOne(doc);
    } catch (e) {
      if (isDup(e)) throw new DuplicateKeyError();
      throw e;
    }
  }
  async insertMany(docs: Doc[]) {
    if (!docs.length) return 0;
    try {
      return (await this.c.insertMany(docs, { ordered: false })).insertedCount;
    } catch (e) {
      // MongoBulkWriteError: bỏ qua trùng _id (job/migrate chạy lại), lỗi khác thì ném
      const err = e as {
        code?: number;
        writeErrors?: { code: number }[];
        result?: { insertedCount: number };
      };
      const errs = err.writeErrors ?? [];
      if (errs.length && errs.every((w) => w.code === 11000)) return err.result?.insertedCount ?? 0;
      throw e;
    }
  }
  async replaceOne(filter: Filter, doc: Doc) {
    const { _id: _ignored, ...rest } = doc;
    return (await this.c.replaceOne(filter, rest)).matchedCount > 0;
  }
  count(filter: Filter = {}) {
    return this.c.countDocuments(filter);
  }
}

export class MongoStore implements Store {
  private indexed = new Set<string>();
  constructor(private db: Db) {}
  coll(name: string): Coll {
    return new MongoColl(this.db.collection(name));
  }
  async listCollections() {
    return (await this.db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).sort();
  }
  /** collection giao dịch (§10.10): theo agent + thời gian, theo thời gian, theo bucket (sharding L2) */
  async ensureTxIndexes(name: string) {
    if (this.indexed.has(name)) return;
    const c = this.db.collection(name);
    await c.createIndex({ "_m.kind": 1, "v1.idAgent": 1, "_m.createdAt": -1 }, { name: "kind_agent_time" });
    await c.createIndex({ "_m.kind": 1, "_m.createdAt": -1 }, { name: "kind_time" });
    this.indexed.add(name);
  }

  async ensureConfigIndexes(name: string) {
    if (this.indexed.has(name)) return;
    const c = this.db.collection(name);
    await c.createIndex({ "_m.kind": 1, "_m.key": 1 }, { unique: true, name: "kind_key" });
    // §10.1: trong một tổng đài email là duy nhất với user chưa archive
    await c.createIndex({ "_m.kind": 1, "v1.email": 1 }, {
      unique: true,
      name: "user_email_active",
      partialFilterExpression: { "_m.kind": "user", "_m.isArchived": false },
    });
    // tra agent theo team (§10.4 P1). SIP không còn ở agent (§10.12) → bỏ index agent_idSip cũ
    await c.dropIndex("agent_idSip").catch(() => {});
    // §10.12a: trong 1 tenant không có 2 connector giống hệt – ghi thẳng, trùng → E11000
    await c.createIndex({ "_m.kind": 1, "v1.fingerprint": 1 }, {
      unique: true,
      name: "connector_fingerprint",
      partialFilterExpression: { "_m.kind": "connector", "_m.isArchived": false },
    });
    // §10.12: một user chỉ thuộc một integrator (unique multikey giữa các doc integrator chưa archive)
    await c.createIndex({ "_m.kind": 1, "v1.members": 1 }, {
      unique: true,
      name: "integrator_member",
      partialFilterExpression: {
        "_m.kind": "integrator",
        "_m.isArchived": false,
        "v1.members.0": { $exists: true },
      },
    });
    await c.createIndex({ "_m.kind": 1, "v1.idTeam": 1 }, {
      name: "agent_idTeam",
      partialFilterExpression: { "_m.kind": "agent" },
    });
    this.indexed.add(name);
  }
}
