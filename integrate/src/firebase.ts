// Firebase Admin SDK – khởi tạo lười (chỉ khi cần), chạy bằng service account runtime của Cloud Run
// (play-publisher – 1 account duy nhất). Local/test: inject bản giả qua các interface dưới.
import type { Config } from "./config.ts";

export interface DecodedToken {
  uid: string;
  email?: string;
  email_verified?: boolean;
  firebase?: { sign_in_provider?: string };
}

export interface AuthAdmin {
  verifyIdToken(token: string): Promise<DecodedToken>;
  getClaims(uid: string): Promise<Record<string, unknown>>;
  setClaims(uid: string, claims: Record<string, unknown>): Promise<void>;
}

/** Ghi bản chiếu cấu hình cho client (§12.2) – Firestore (default) */
export interface Projector {
  set(path: string, data: Record<string, unknown>): Promise<void>;
}

/** Nguồn giao dịch client ghi trên Firestore (<t>_calls, <t>_agentLogs) cho job đợt */
export interface TxSource {
  pending(coll: string, limit: number): Promise<{ id: string; data: Record<string, unknown> }[]>;
  markFlushed(coll: string, ids: string[], expireAt: Date): Promise<void>;
}

// deno-lint-ignore no-explicit-any
type Any = any;
let appP: Promise<Any> | undefined;

function app(cfg: Config): Promise<Any> {
  appP ??= (async () => {
    const { initializeApp, getApps, applicationDefault } = await import("firebase-admin/app");
    return getApps()[0] ?? initializeApp({
      credential: applicationDefault(),
      projectId: cfg.firebaseProject || undefined,
      databaseURL: cfg.rtdbUrl || undefined,
    });
  })();
  return appP;
}

async function firestore(cfg: Config): Promise<Any> {
  const { getFirestore } = await import("firebase-admin/firestore");
  const a = await app(cfg);
  return cfg.firestoreDb && cfg.firestoreDb !== "(default)"
    ? getFirestore(a, cfg.firestoreDb)
    : getFirestore(a);
}

export function firebaseAuth(cfg: Config): AuthAdmin {
  const auth = async () => (await import("firebase-admin/auth")).getAuth(await app(cfg));
  return {
    async verifyIdToken(token) {
      return (await auth()).verifyIdToken(token, true);
    },
    async getClaims(uid) {
      return ((await (await auth()).getUser(uid)).customClaims ?? {}) as Record<string, unknown>;
    },
    async setClaims(uid, claims) {
      await (await auth()).setCustomUserClaims(uid, claims);
    },
  };
}

export function firestoreProjector(cfg: Config): Projector {
  return {
    async set(path, data) {
      await (await firestore(cfg)).doc(path).set(data, { merge: false });
    },
  };
}

export function firestoreTxSource(cfg: Config): TxSource {
  return {
    async pending(coll, limit) {
      const db = await firestore(cfg);
      const snap = await db.collection(coll).where("_flushedAt", "==", null).limit(limit).get();
      return snap.docs.map((d: Any) => ({ id: d.id, data: d.data() }));
    },
    async markFlushed(coll, ids, expireAt) {
      const db = await firestore(cfg);
      const { FieldValue } = await import("firebase-admin/firestore");
      for (let i = 0; i < ids.length; i += 400) {
        const batch = db.batch();
        for (const id of ids.slice(i, i + 400)) {
          batch.update(db.collection(coll).doc(id), {
            _flushedAt: FieldValue.serverTimestamp(),
            _expireAt: expireAt,
          });
        }
        await batch.commit();
      }
    },
  };
}

// ---------------------------------------------------------------- bản giả cho test / local

export class MemoryProjector implements Projector {
  readonly docs = new Map<string, Record<string, unknown>>();
  set(path: string, data: Record<string, unknown>) {
    this.docs.set(path, structuredClone(data));
    return Promise.resolve();
  }
}

export class MemoryTxSource implements TxSource {
  readonly colls = new Map<string, Map<string, Record<string, unknown>>>();
  add(coll: string, id: string, data: Record<string, unknown>) {
    if (!this.colls.has(coll)) this.colls.set(coll, new Map());
    this.colls.get(coll)!.set(id, { ...data, _flushedAt: null });
  }
  pending(coll: string, limit: number) {
    const m = this.colls.get(coll) ?? new Map();
    return Promise.resolve(
      [...m.entries()].filter(([, d]) => d._flushedAt === null).slice(0, limit).map(([id, data]) => ({
        id,
        data,
      })),
    );
  }
  markFlushed(coll: string, ids: string[], expireAt: Date) {
    for (const id of ids) {
      Object.assign(this.colls.get(coll)!.get(id)!, { _flushedAt: new Date(), _expireAt: expireAt });
    }
    return Promise.resolve();
  }
}
