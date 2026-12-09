import { MongoClient } from "mongodb";

let client: MongoClient | undefined;

/** Một MongoClient dùng chung cho cả tiến trình (Cloud Run tái sử dụng instance). */
export function mongo(srv: string): MongoClient {
  if (!srv) throw new Error("MONGO_SRV chưa cấu hình");
  client ??= new MongoClient(srv, { serverSelectionTimeoutMS: 5000, maxPoolSize: 5, appName: "integrate" });
  return client;
}

/** ping + danh sách database (chỉ đọc) – dùng cho /healthz/mongo. */
export async function mongoHealth(
  srv: string,
): Promise<{ ok: boolean; ms: number; databases?: string[]; error?: string }> {
  const t0 = performance.now();
  try {
    const c = mongo(srv);
    await c.db("admin").command({ ping: 1 });
    const { databases } = await c.db("admin").admin().listDatabases({ nameOnly: true });
    return { ok: true, ms: Math.round(performance.now() - t0), databases: databases.map((d) => d.name) };
  } catch (e) {
    return { ok: false, ms: Math.round(performance.now() - t0), error: (e as Error).name };
  }
}
