// Khung chuyển dữ liệu (§10.4): mỗi collection cũ có một mapper → envelope trong database `omnibox`.
// Chạy lại vẫn ra cùng kết quả: cấu hình upsert theo (kind, key) và noop khi không đổi; giao dịch _id cố định.
// --dry-run: chỉ đọc + ánh xạ + đếm, không ghi.
import type { Doc, Store } from "../db/store.ts";
import { configColl } from "../db/naming.ts";
import { appendTx, type LegacyRef, type TxInput, upsertByKey, type WriteCtx } from "../db/envelope.ts";
import { payloadKey, schemaOf, validate } from "../schema/registry.ts";

/** Một bản ghi cũ ánh xạ thành 0..n thực thể đích */
export type Mapped =
  | {
    type: "config";
    tenant: string;
    kind: string;
    key: string;
    _id: string;
    data: Record<string, unknown>;
    archived?: boolean;
    /** ms – thời điểm tạo gốc (② chốt 2026-12-10: _m.createdAt lấy theo dữ liệu gốc) */
    createdAt?: number;
    legacy?: LegacyRef;
  }
  | {
    type: "tx";
    tenant: string;
    kind: string;
    _id: string;
    at: number;
    data: Record<string, unknown>;
    legacy?: LegacyRef;
  };

/** doc bị loại ở cổng chất lượng (§10.9) – không ghi, chỉ báo cáo (không có giá trị dữ liệu) */
export interface Rejected {
  tenant: string;
  kind: string;
  _id: string;
  legacy?: LegacyRef;
  reasons: string[];
}

export interface Mapper {
  /** tên nguồn, vd. "user-service.agent_<cc>" */
  source: string;
  /** danh sách collection nguồn trong DB cũ (có thể nhiều collection theo tổng đài) */
  collections(legacy: Store): Promise<string[]>;
  map(doc: Doc, collection: string): Promise<Mapped[]> | Mapped[];
  /** nạp dữ liệu tra cứu trước khi map (vd. tập idUser hợp lệ) – gọi cả dry-run lẫn ghi thật */
  prepare?(db: (name: string) => Store): Promise<void>;
  /**
   * mapper gộp nhiều doc cũ thành một doc đích (vd. integrator "mặc định" mỗi tenant – §10.12):
   * map() chỉ gom, trả []; finalize() trả kết quả sau khi đọc hết (doc đã gom không tính là bỏ qua)
   */
  finalize?(): Promise<Mapped[]> | Mapped[];
  /** thống kê riêng của mapper (chỉ số đếm, không giá trị) – đưa vào verify khi dry-run */
  report?(): Record<string, unknown>;
  /** kiểm tra chéo khi --dry-run (vd. khớp với DB cũ khác); `db(name)` mở database cũ bất kỳ */
  verify?(db: (name: string) => Store): Promise<Record<string, unknown>>;
}

export interface MigrateStats {
  source: string;
  read: number;
  skipped: number;
  create: number;
  update: number;
  noop: number;
  txInserted: number;
  checksum: string;
  byTenant: Record<string, number>;
  archived: number;
  /** số doc bị loại theo lý do (đã bỏ phần chỉ số mảng) */
  rejected: Record<string, number>;
  rejectedList: Rejected[];
  verify?: Record<string, unknown>;
}

async function sha256(s: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function runMigration(
  legacy: Store,
  target: Store,
  mapper: Mapper,
  ctx: WriteCtx,
  opts: {
    dryRun: boolean;
    tenant?: string;
    limits: { maxDocs: number; maxBytes: number };
    db?: (name: string) => Store;
  },
): Promise<MigrateStats> {
  const st: MigrateStats = {
    source: mapper.source,
    read: 0,
    skipped: 0,
    create: 0,
    update: 0,
    noop: 0,
    txInserted: 0,
    checksum: "",
    byTenant: {},
    archived: 0,
    rejected: {},
    rejectedList: [],
  };
  if (mapper.prepare && opts.db) await mapper.prepare(opts.db);
  const mappedAll: Mapped[] = [];
  // cổng chất lượng: payload phải đúng schema của kind (§10.9) – sai thì loại, không làm hỏng cả lượt
  const gate = (out: Mapped[]) => {
    for (const m of out.filter((m) => !opts.tenant || m.tenant === opts.tenant)) {
      const reasons = validate(m.data, schemaOf(m.kind).jsonSchema, payloadKey(schemaOf(m.kind)));
      if (m.type === "tx" && !(Number.isFinite(m.at) && m.at > 0)) {
        reasons.push("at: thời điểm không hợp lệ");
      }
      if (reasons.length) {
        st.rejectedList.push({ tenant: m.tenant, kind: m.kind, _id: m._id, legacy: m.legacy, reasons });
        for (const r of reasons) {
          const k = `${m.kind}: ${r.replace(/\[\d+\]/g, "[]")}`;
          st.rejected[k] = (st.rejected[k] ?? 0) + 1;
        }
      } else mappedAll.push(m);
    }
  };
  for (const coll of await mapper.collections(legacy)) {
    for (const doc of await legacy.coll(coll).find({})) {
      st.read++;
      const out = await mapper.map(doc, coll);
      if (!out.length && !mapper.finalize) st.skipped++;
      gate(out);
    }
  }
  if (mapper.finalize) gate(await mapper.finalize());
  if (mapper.report) st.verify = { ...mapper.report() };
  // checksum ổn định: sắp theo (tenant, kind, _id) rồi băm – so được giữa các lần chạy
  mappedAll.sort((a, b) => `${a.tenant}|${a.kind}|${a._id}`.localeCompare(`${b.tenant}|${b.kind}|${b._id}`));
  st.checksum = await sha256(JSON.stringify(mappedAll));
  for (const m of mappedAll) {
    st.byTenant[m.tenant] = (st.byTenant[m.tenant] ?? 0) + 1;
    if (m.type === "config" && m.archived) st.archived++;
  }
  if (opts.dryRun) {
    if (mapper.verify && opts.db) st.verify = { ...st.verify, ...await mapper.verify(opts.db) };
    return st;
  }

  const tx = new Map<
    string,
    { tenant: string; kind: string; items: TxInput[] }
  >();
  for (const m of mappedAll) {
    if (m.type === "config") {
      const r = await upsertByKey(target, ctx, configColl(m.tenant), m.tenant, m.kind, m.key, m.data, {
        _id: m._id,
        archived: m.archived,
        createdAt: m.createdAt,
        legacy: m.legacy ?? null,
        replace: true,
      });
      st[r.op]++;
    } else {
      const k = `${m.tenant}|${m.kind}`;
      if (!tx.has(k)) tx.set(k, { tenant: m.tenant, kind: m.kind, items: [] });
      tx.get(k)!.items.push({ _id: m._id, at: m.at, data: m.data, legacy: m.legacy ?? null });
    }
  }
  for (const { tenant, kind, items } of tx.values()) {
    st.txInserted += (await appendTx(target, ctx, tenant, kind, items, opts.limits)).inserted;
  }
  // nhật ký chuyển dữ liệu (kind: migration) trong <t>_config của từng tổng đài liên quan
  const at = (ctx.now ?? Date.now)();
  for (const [tenant, count] of Object.entries(st.byTenant)) {
    await upsertByKey(target, ctx, configColl(tenant), tenant, "migration", `${mapper.source}@${at}`, {
      source: mapper.source,
      count,
      read: st.read,
      create: st.create,
      update: st.update,
      noop: st.noop,
      txInserted: st.txInserted,
      checksum: st.checksum,
      rejected: st.rejected,
      commit: ctx.commit,
    });
  }
  return st;
}

/** registry mapper – P1+ đăng ký (user-service.agent_, role_, …) */
export const mappers = new Map<string, Mapper>();
export const registerMapper = (m: Mapper) => mappers.set(m.source, m);
