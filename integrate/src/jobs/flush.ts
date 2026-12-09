// Job đợt (§12): đẩy giao dịch client ghi trên Firestore (<t>_calls, <t>_agentLogs) sang Mongo
// (<t>_<timeNumber>) rồi đánh dấu _flushedAt + _expireAt (TTL Firestore xoá sau). Idempotent: _id = id doc
// Firestore (callId…), chạy trùng không ghi trùng → không cần khoá job.
import type { Store } from "../db/store.ts";
import { appendTx, type TxLimits, type WriteCtx } from "../db/envelope.ts";
import type { TxSource } from "../firebase.ts";

export const FLUSH_KINDS: Record<string, string> = { calls: "call", agentLogs: "agentLog" };

function atOf(d: Record<string, unknown>): number {
  const v = d.at ?? d.createdAt ?? d.timestamp;
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "toMillis" in v) return (v as { toMillis(): number }).toMillis();
  if (typeof v === "string") return Date.parse(v);
  return Date.now();
}

export async function flushTenant(
  store: Store,
  src: TxSource,
  ctx: WriteCtx,
  tenant: string,
  limits: TxLimits,
  opts: { batch?: number; ttlDays?: number } = {},
) {
  const out: Record<string, { read: number; inserted: number }> = {};
  for (const [suffix, kind] of Object.entries(FLUSH_KINDS)) {
    const coll = `${tenant}_${suffix}`;
    const rows = await src.pending(coll, opts.batch ?? 500);
    if (!rows.length) continue;
    const items = rows.map((r) => {
      const { _flushedAt: _a, _expireAt: _b, ...data } = r.data;
      return { _id: r.id, at: atOf(data), data };
    });
    const res = await appendTx(store, ctx, tenant, kind, items, limits);
    await src.markFlushed(
      coll,
      rows.map((r) => r.id),
      new Date(Date.now() + (opts.ttlDays ?? 7) * 86_400_000),
    );
    out[kind] = { read: rows.length, inserted: res.inserted };
  }
  return out;
}
