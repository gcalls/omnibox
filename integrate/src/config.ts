// Cấu hình đọc từ env (sinh từ 1config/env/<mode>.env qua 1config/cp.sh, hoặc env của Cloud Run do CI đặt).
export interface Config {
  port: number;
  mode: string;
  commit: string;
  mongoSrv: string;
  mongoDb: string;
  basicUser: string;
  basicPass: string;
  firebaseProject: string;
  firestoreDb: string;
  rtdbUrl: string;
  /** base64 32 byte – AES-256-GCM cho bí mật trong vN.fields */
  encryptionKey: string;
  corsOrigins: string[];
  /** ngưỡng tạo collection giao dịch mới (§10.1) – hỏi lại khi làm tới (§10.6 #3) */
  txMaxDocs: number;
  txMaxBytes: number;
  /** số mục _h giữ lại (mục đầu luôn là lúc tạo) */
  historyMax: number;
}

export function loadConfig(env: (k: string) => string | undefined = (k) => Deno.env.get(k)): Config {
  return {
    port: Number(env("PORT") ?? 8080),
    mode: env("APP_MODE") ?? "local",
    commit: env("APP_COMMIT") ?? "dev",
    mongoSrv: env("MONGO_SRV") ?? "",
    mongoDb: env("MONGO_DB") ?? "omnibox",
    basicUser: env("BASIC_AUTH_USER") ?? "",
    basicPass: env("BASIC_AUTH_PASS") ?? "",
    firebaseProject: env("FIREBASE_PROJECT") ?? "",
    firestoreDb: env("FIRESTORE_DB") ?? "(default)",
    rtdbUrl: env("RTDB_URL") ?? "",
    encryptionKey: env("ENCRYPTION_KEY") ?? "",
    corsOrigins:
      (env("CORS_ORIGINS") ?? "https://call.gcalls.co,https://callbox.gcalls.co,http://localhost:3000")
        .split(",").map((s) => s.trim()).filter(Boolean),
    txMaxDocs: Number(env("TX_MAX_DOCS") ?? 200_000),
    txMaxBytes: Number(env("TX_MAX_BYTES") ?? 32 * 1024 * 1024),
    historyMax: Number(env("HISTORY_MAX") ?? 50),
  };
}
