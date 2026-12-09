import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";

const cfg = loadConfig();
Deno.serve({ port: cfg.port, hostname: "0.0.0.0" }, createApp(cfg).fetch);
