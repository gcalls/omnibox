// Document 3 phần (§10.2): _m (meta) · vN (dữ liệu theo phiên bản) · _h (lịch sử, mục đầu luôn là lúc tạo).
//  - Cấu hình (<t>_config, global_config): upsert theo (_m.kind, _m.key), xoá = _m.isArchived → không sinh dị bản.
//    Không đổi gì thì KHÔNG ghi (noop) → chuyển dữ liệu chạy lại vẫn ra cùng kết quả.
//  - Giao dịch (<t>_<timeNumber>): chỉ insert, _id cố định → chạy lại không ghi trùng.
import { type Doc, DuplicateKeyError, type Store } from "./store.ts";
import { configColl, PRE_EPOCH, timeNumber, txColl } from "./naming.ts";
import { bucketOf, payloadKey, schemaOf, validate } from "../schema/registry.ts";

/** nguồn gốc bản ghi DB cũ – chỉ có với dữ liệu chuyển sang, doc mới = null (khoá luôn có – §10.2) */
export interface LegacyRef {
  db: string;
  collection: string;
  _id: string;
}

export interface Origin {
  by: "migration" | "api" | "job" | "seed";
  service: "integrate";
  commit: string;
  /** api đã tạo doc (vd. "migration:user-service.agent_", "mongodb:agentUpsert") */
  api: string;
  legacy: LegacyRef | null;
}

export interface Meta {
  kind: string;
  tenant: string;
  key: string;
  env: string;
  origin: Origin;
  isArchived: boolean;
  rev: number;
  createdAt: number;
  updatedAt: number;
  ver: string[];
  /** semver schema của kind lúc ghi (§10.7) */
  schema: string;
  /** 0–1023, không đổi – shard key L2 / chia việc song song (§10.8) */
  bucket: number;
}

export interface HistoryEntry {
  at: number;
  op: "create" | "update" | "archive" | "restore" | "insert";
  api: string;
  by: string;
  ip?: string;
  fields?: string[];
}

export interface Envelope extends Doc {
  _id: string;
  _m: Meta;
  _h: HistoryEntry[];
}

/** Ngữ cảnh ghi: ai/ở đâu/môi trường – đi vào _m.origin và _h */
export interface WriteCtx {
  env: string;
  commit: string;
  by: string; // idUser | "system"
  api: string; // vd. "migration:user-service.agent_x" | "mongodb:agentUpsert" (apiKey luôn đã che)
  origin: Origin["by"];
  ip?: string;
  historyMax: number;
  now?: () => number;
}

export type WriteResult = { op: "create" | "update" | "noop"; doc: Envelope };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function trimHistory(h: HistoryEntry[], max: number): HistoryEntry[] {
  if (h.length <= max) return h;
  return [h[0], ...h.slice(h.length - (max - 1))];
}

function entry(ctx: WriteCtx, op: HistoryEntry["op"], at: number, fields?: string[]): HistoryEntry {
  const e: HistoryEntry = { at, op, api: ctx.api, by: ctx.by };
  if (ctx.ip) e.ip = ctx.ip;
  if (fields?.length) e.fields = fields;
  return e;
}

/**
 * Upsert một thực thể cấu hình theo (kind, key).
 * `data` là các trường của phiên bản `ver` (mặc định v1) cần đặt; trường không nhắc tới giữ nguyên.
 * Dùng read-modify-write có kiểm tra _m.rev (optimistic) để giữ quy tắc _h (mục đầu = lúc tạo).
 */
export async function upsertByKey(
  store: Store,
  ctx: WriteCtx,
  coll: string,
  tenant: string,
  kind: string,
  key: string,
  data: Record<string, unknown>,
  opts: {
    _id?: string;
    archived?: boolean;
    createdAt?: number;
    /** nguồn DB cũ (chỉ migration) */
    legacy?: LegacyRef | null;
    /** true: payload = data (bỏ trường cũ không còn trong data) – dùng cho migration; false: chỉ đặt trường nêu ra */
    replace?: boolean;
  } = {},
): Promise<WriteResult> {
  const sch = schemaOf(kind);
  const ver = payloadKey(sch);
  const bucket = bucketOf(tenant, kind, key);
  const c = store.coll(coll);
  const now = (ctx.now ?? Date.now)();
  for (let attempt = 0; attempt < 5; attempt++) {
    const cur = (await c.findOne({ "_m.kind": kind, "_m.key": key })) as Envelope | null;
    if (!cur) {
      const errs = validate(data, sch.jsonSchema, ver);
      if (errs.length) {
        throw new Error(`${kind}/${key} sai schema ${sch.version}: ${errs.slice(0, 5).join("; ")}`);
      }
      if (coll.endsWith("_config")) await store.ensureConfigIndexes(coll);
      const doc: Envelope = {
        _id: opts._id ?? crypto.randomUUID(),
        _m: {
          kind,
          tenant,
          key,
          env: ctx.env,
          origin: {
            by: ctx.origin,
            service: "integrate",
            commit: ctx.commit,
            api: ctx.api,
            legacy: opts.legacy ?? null,
          },
          isArchived: opts.archived ?? false,
          rev: 1,
          createdAt: opts.createdAt ?? now,
          updatedAt: now,
          ver: [ver],
          schema: sch.version,
          bucket,
        },
        [ver]: data,
        _h: [entry(ctx, "create", now)],
      };
      try {
        await c.insertOne(doc);
        return { op: "create", doc };
      } catch (e) {
        if (e instanceof DuplicateKeyError) continue; // ghi đồng thời → đọc lại
        throw e;
      }
    }
    const prev = (cur[ver] ?? {}) as Record<string, unknown>;
    const keys = opts.replace
      ? [...new Set([...Object.keys(prev), ...Object.keys(data)])]
      : Object.keys(data);
    const changed = keys.filter((k) => !same(prev[k], data[k]));
    const archiveChange = opts.archived !== undefined && opts.archived !== cur._m.isArchived;
    // nâng meta (schema/bucket/createdAt) cho doc cũ – PATCH, không đổi payload
    const metaChanged: string[] = [];
    if (cur._m.schema !== sch.version) metaChanged.push("_m.schema");
    if (cur._m.bucket !== bucket) metaChanged.push("_m.bucket");
    if (opts.createdAt !== undefined && cur._m.createdAt !== opts.createdAt) metaChanged.push("_m.createdAt");
    if (cur._m.origin.api === undefined) metaChanged.push("_m.origin.api");
    if (
      opts.legacy !== undefined
        ? !same(cur._m.origin.legacy, opts.legacy)
        : cur._m.origin.legacy === undefined
    ) {
      metaChanged.push("_m.origin.legacy");
    }
    if (!changed.length && !archiveChange && !metaChanged.length) return { op: "noop", doc: cur };
    const merged = opts.replace ? { ...data } : { ...prev, ...data };
    const errs = validate(merged, sch.jsonSchema, ver);
    if (errs.length) {
      throw new Error(`${kind}/${key} sai schema ${sch.version}: ${errs.slice(0, 5).join("; ")}`);
    }
    const op: HistoryEntry["op"] = archiveChange ? (opts.archived ? "archive" : "restore") : "update";
    const next: Envelope = {
      ...cur,
      _m: {
        ...cur._m,
        isArchived: opts.archived ?? cur._m.isArchived,
        rev: cur._m.rev + 1,
        updatedAt: now,
        createdAt: opts.createdAt ?? cur._m.createdAt,
        origin: {
          ...cur._m.origin,
          api: cur._m.origin.api ?? ctx.api,
          legacy: opts.legacy !== undefined ? opts.legacy : cur._m.origin.legacy ?? null,
        },
        ver: cur._m.ver.includes(ver) ? cur._m.ver : [...cur._m.ver, ver],
        schema: sch.version,
        bucket,
      },
      [ver]: merged,
      _h: trimHistory([...cur._h, entry(ctx, op, now, [...changed, ...metaChanged])], ctx.historyMax),
    };
    if (await c.replaceOne({ _id: cur._id, "_m.rev": cur._m.rev }, next)) return { op: "update", doc: next };
  }
  throw new Error(`upsertByKey: ghi đồng thời quá nhiều lần (${coll} ${kind}/${key})`);
}

export const archiveByKey = (
  store: Store,
  ctx: WriteCtx,
  coll: string,
  tenant: string,
  kind: string,
  key: string,
) => upsertByKey(store, ctx, coll, tenant, kind, key, {}, { archived: true });

/** Đọc thực thể cấu hình còn hoạt động */
export function getConfig(store: Store, tenant: string, kind: string, key: string): Promise<Envelope | null> {
  return store.coll(configColl(tenant)).findOne({
    "_m.kind": kind,
    "_m.key": key,
    "_m.isArchived": false,
  }) as Promise<
    Envelope | null
  >;
}

// ---------------------------------------------------------------- giao dịch

export interface TxInput {
  _id: string; // cố định (callId, id log…) → idempotent
  at: number; // ms – thời điểm phát sinh
  data: Record<string, unknown>;
  legacy?: LegacyRef | null;
}

export interface TxLimits {
  maxDocs: number;
  maxBytes: number;
}

interface TxIndexV1 {
  from: number;
  to: number;
  count: number;
  bytes: number;
  sealed: boolean;
}

/**
 * Ghi thêm giao dịch (§10.1). Dữ liệu trước mốc → <t>_000000000; còn lại → collection đang mở,
 * vượt ngưỡng thì niêm phong và mở <t>_<timeNumber>. Mục lục: kind "txCollection" trong <t>_config.
 */
export async function appendTx(
  store: Store,
  ctx: WriteCtx,
  tenant: string,
  kind: string,
  items: TxInput[],
  limits: TxLimits,
): Promise<{ inserted: number; collections: string[] }> {
  const cfg = configColl(tenant);
  const byColl = new Map<string, TxInput[]>();
  const sorted = [...items].sort((a, b) => a.at - b.at);
  // mục lục hiện có: tên → trạng thái; collection mang timeNumber lúc mở nên chọn theo thời điểm phát sinh
  const index = new Map<string, TxIndexV1>();
  for (const d of await store.coll(cfg).find({ "_m.kind": "txCollection" })) index.set(d._m.key, d.v1);
  const suffix = (n: string) => n.slice(n.lastIndexOf("_") + 1);
  for (const it of sorted) {
    const tn = timeNumber(it.at);
    let name: string;
    if (tn === PRE_EPOCH) {
      name = txColl(tenant, PRE_EPOCH);
    } else {
      // collection mới nhất mở trước (hoặc đúng) thời điểm này → cùng _id luôn về cùng collection (idempotent)
      const cand = [...index.keys()].filter((n) => suffix(n) !== PRE_EPOCH && suffix(n) <= tn).sort().pop();
      const st = cand ? index.get(cand)! : undefined;
      const pending = cand ? byColl.get(cand)?.length ?? 0 : 0;
      const full = st ? st.count + pending >= limits.maxDocs || st.bytes >= limits.maxBytes : true;
      if (cand && (st!.sealed || !full || suffix(cand) === tn)) {
        name = cand;
      } else {
        if (cand && !st!.sealed) {
          st!.sealed = true;
          await upsertByKey(store, ctx, cfg, tenant, "txCollection", cand, {
            ...st!,
            count: st!.count,
            sealed: true,
          });
        }
        name = txColl(tenant, tn);
        index.set(name, { from: it.at, to: it.at, count: 0, bytes: 0, sealed: false });
      }
    }
    if (!byColl.has(name)) byColl.set(name, []);
    byColl.get(name)!.push(it);
  }

  let inserted = 0;
  const now = (ctx.now ?? Date.now)();
  for (const [name, list] of byColl) {
    const docs = list.map((it) => ({
      _id: it._id,
      _m: {
        kind,
        tenant,
        key: it._id,
        env: ctx.env,
        origin: {
          by: ctx.origin,
          service: "integrate",
          commit: ctx.commit,
          api: ctx.api,
          legacy: it.legacy ?? null,
        },
        isArchived: false,
        rev: 1,
        createdAt: it.at,
        updatedAt: now,
        ver: [payloadKey(schemaOf(kind))],
        schema: schemaOf(kind).version,
        bucket: bucketOf(tenant, kind, it._id),
      },
      v1: it.data,
      _h: [entry(ctx, "insert", now)],
    }));
    await store.ensureTxIndexes(name);
    const n = await store.coll(name).insertMany(docs);
    inserted += n;
    const prev = ((await store.coll(cfg).findOne({ "_m.kind": "txCollection", "_m.key": name }))?.v1 ??
      { from: list[0].at, to: list[0].at, count: 0, bytes: 0, sealed: false }) as TxIndexV1;
    const bytes = docs.reduce((s, d) => s + JSON.stringify(d).length, 0);
    await upsertByKey(store, ctx, cfg, tenant, "txCollection", name, {
      from: Math.min(prev.from, list[0].at),
      to: Math.max(prev.to, list[list.length - 1].at),
      count: prev.count + n,
      bytes: prev.bytes + (n ? Math.round(bytes * n / docs.length) : 0),
      sealed: prev.sealed,
    });
  }
  return { inserted, collections: [...byColl.keys()] };
}
