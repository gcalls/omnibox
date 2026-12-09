// Cấu hình đọc từ env (sinh từ 1config/env/<mode>.env qua 1config/cp.sh, hoặc env của Cloud Run do CI đặt).
export interface Config {
  port: number;
  mode: string;
  commit: string;
  mongoSrv: string;
  basicUser: string;
  basicPass: string;
}

export function loadConfig(env: (k: string) => string | undefined = (k) => Deno.env.get(k)): Config {
  return {
    port: Number(env("PORT") ?? 8080),
    mode: env("APP_MODE") ?? "local",
    commit: env("APP_COMMIT") ?? "dev",
    mongoSrv: env("MONGO_SRV") ?? "",
    basicUser: env("BASIC_AUTH_USER") ?? "",
    basicPass: env("BASIC_AUTH_PASS") ?? "",
  };
}
