// Semantic versioning cho database (duyệt 2026-12-10 – note.md §10.7):
//   dbVersion  : quy ước chung (tên collection, vỏ _m/_h, cách chia)        – global_config kind dbVersion key "omnibox"
//   <kind>@<M> : schema từng kind, MAJOR = khoá payload v<M>               – global_config kind schema key "<kind>@<M>"
//   MAJOR: không tương thích → v2 song song v1 (mở rộng → chuyển → thu hẹp)
//   MINOR: thêm tương thích ngược (trường tuỳ chọn, enum, index)
//   PATCH: sửa dữ liệu, không đổi hình dạng
//   0.x.y: kind chưa được duyệt ánh xạ (chưa ổn định)
// Đổi jsonSchema mà không tăng version → test schema_test.ts (lock.json) báo lỗi.

export const DB_VERSION = "1.0.0";

export type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  additionalProperties?: boolean;
  enum?: unknown[];
};

export interface KindSchema {
  kind: string;
  version: string;
  /** schema của payload v<MAJOR> */
  jsonSchema: JsonSchema;
  changelog: { version: string; date: string; note: string }[];
  /** ràng buộc nghiệp vụ JSON Schema tối giản không diễn tả được (chạy sau validate) */
  rules?: (v: Record<string, unknown>, path: string) => string[];
}

const num = { type: "number" }, str = { type: "string" }, bool = { type: "boolean" };
const loose: JsonSchema = { type: "object", additionalProperties: true };
const strOrNull = { type: ["string", "null"] };
const strArr = { type: "array", items: str };
const anyVal: JsonSchema = {}; // dữ liệu cũ giữ nguyên hình dạng (object | array | string | null)
const authSchema: JsonSchema = {
  type: "object",
  properties: {
    method: str,
    parameters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: str,
          in: strOrNull,
          label: strOrNull,
          secret: bool,
          exposure: { type: "string", enum: ["client", "server"] },
        },
        required: ["name", "secret", "exposure"],
        additionalProperties: false,
      },
    },
    endpoint: strOrNull,
  },
  required: ["method", "parameters"],
  additionalProperties: false,
};
const endpointSchema: JsonSchema = {
  type: "object",
  properties: {
    name: str,
    op: { type: "string", enum: ["read", "write", "auth"] },
    method: strOrNull,
    url: strOrNull,
    transport: { type: "string", enum: ["relay", "direct"] },
  },
  required: ["name", "op", "transport"],
  additionalProperties: true, // parameters, header, hardParams, response, deep_parameters, trigger, label… giữ nguyên
};

export const SCHEMAS: Record<string, KindSchema> = {
  agent: {
    kind: "agent",
    version: "1.0.0",
    jsonSchema: {
      type: "object",
      properties: {
        _v: str,
        role: str,
        accessPermission: { type: "array", items: str },
        idTeam: { type: ["string", "null"] },
        isActive: bool,
        isLeader: bool,
        notes: { type: ["string", "null"] },
        activeAt: { type: ["number", "null"] },
        createdAt: num,
        updatedAt: num,
      },
      required: ["role"],
      additionalProperties: false,
    },
    changelog: [{
      version: "1.0.0",
      date: "2026-12-10",
      note:
        "từ user-service.agent_<cc>; bỏ idSip (SIP là credential của integrator – §10.12), ghi đè trước P5",
    }],
  },
  role: {
    kind: "role",
    version: "1.0.0",
    jsonSchema: {
      type: "object",
      properties: {
        _v: str,
        name: str,
        roleLevel: { type: ["string", "null"] },
        createdAt: num,
        updatedAt: num,
      },
      required: ["name"],
      additionalProperties: false,
    },
    changelog: [{ version: "1.0.0", date: "2026-12-10", note: "từ user-service.role_<cc>" }],
  },
  team: {
    kind: "team",
    version: "1.0.0",
    jsonSchema: {
      type: "object",
      properties: {
        _v: str,
        name: str,
        leaders: { type: "array", items: str },
        createdAt: num,
        updatedAt: num,
      },
      required: ["name"],
      additionalProperties: false,
    },
    changelog: [{ version: "1.0.0", date: "2026-12-10", note: "từ user-service.team_<cc>" }],
  },
  migration: {
    kind: "migration",
    version: "1.0.0",
    jsonSchema: loose,
    changelog: [{ version: "1.0.0", date: "2026-12-10", note: "nhật ký chuyển dữ liệu" }],
  },
  txCollection: {
    kind: "txCollection",
    version: "1.0.0",
    jsonSchema: {
      type: "object",
      properties: { from: num, to: num, count: num, bytes: num, sealed: bool },
      required: ["from", "to", "count", "bytes", "sealed"],
      additionalProperties: false,
    },
    changelog: [{ version: "1.0.0", date: "2026-12-10", note: "mục lục collection giao dịch" }],
  },
  schema: {
    kind: "schema",
    version: "1.0.0",
    jsonSchema: loose,
    changelog: [{ version: "1.0.0", date: "2026-12-10", note: "registry" }],
  },
  dbVersion: {
    kind: "dbVersion",
    version: "1.0.0",
    jsonSchema: loose,
    changelog: [{ version: "1.0.0", date: "2026-12-10", note: "registry" }],
  },
  // P3 · hệ thống tích hợp (note.md §10.12) – 0.x: chờ duyệt dữ liệu thật
  template: {
    kind: "template",
    version: "0.1.0",
    jsonSchema: {
      type: "object",
      properties: {
        name: str,
        version: str,
        family: str,
        edition: { type: "string", enum: ["cloud", "selfhosted"] },
        label: strOrNull,
        description: strOrNull,
        market: {
          type: "object",
          properties: {
            publisher: str,
            visibility: { type: "string", enum: ["public", "unlisted", "private"] },
            tenants: strArr,
            status: { type: "string", enum: ["draft", "review", "published", "deprecated"] },
          },
          required: ["publisher", "visibility", "tenants", "status"],
          additionalProperties: false,
        },
        auth: authSchema,
        endpoints: { type: "array", items: endpointSchema },
        provides: { type: "array", items: { type: "string", enum: ["call", "sms", "ott"] } },
        channels: loose,
        tab: {
          type: ["object", "null"],
          properties: { label: strOrNull, script: strOrNull },
          additionalProperties: false,
        },
        hardParams: anyVal,
      },
      required: ["name", "version", "market", "auth", "endpoints", "provides"],
      additionalProperties: false,
    },
    changelog: [{
      version: "0.1.0",
      date: "2026-12-10",
      note: "từ third-party-service.template + endpoint (§10.12)",
    }],
  },
  // §10.12b (chốt 2026-12-11): connector = proxy phía server tới ĐÚNG 1 host; mỗi endpoint chọn 1 hồ sơ xác thực
  connector: {
    kind: "connector",
    version: "0.4.0",
    jsonSchema: {
      type: "object",
      properties: {
        label: str,
        host: str, // https://acme.freshdesk.com (có thể còn biến {domain} khi chưa điền)
        spec: {
          type: "object",
          properties: {
            from: strOrNull, // "<template>@<version>" – nhãn để sửa hàng loạt; null = custom
            name: str,
            engine: strOrNull, // vd. "m-integrate-service/mio" khi logic còn trong mã cũ
            provides: { type: "array", items: { type: "string", enum: ["call", "sms", "ott"] } },
            channels: loose,
          },
          required: ["from", "name", "provides"],
          additionalProperties: false,
        },
        authProfiles: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: str,
              type: {
                type: "string",
                enum: [
                  "none",
                  "basic",
                  "apiKey",
                  "bearer",
                  "oauth2",
                  "tokenEndpoint",
                  "signature",
                  "sip",
                  "legacy",
                ],
              },
              refresh: loose, // { mode: "lazy" | "cron", every?: "6h" }
            },
            required: ["id", "type"],
            additionalProperties: true, // tham số theo kiểu (inject, tokenUrl, request, extract, alg…) – không secret
          },
        },
        endpoints: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: str,
              op: { type: "string", enum: ["read", "write", "auth"] },
              method: strOrNull,
              path: str, // tương đối với host
              auth: str, // id trong authProfiles
              status: { type: "string", enum: ["active", "eol", "dead"] },
            },
            required: ["name", "op", "path", "auth", "status"],
            additionalProperties: true, // parameters, header, hardParams, response, deep_parameters, trigger…
          },
        },
        links: {
          type: "array",
          items: {
            type: "object",
            properties: { name: str, path: str, vars: anyVal },
            required: ["name", "path"],
            additionalProperties: false,
          },
        },
        config: loose, // tham số không bí mật dùng chung = định danh org
        credentialPolicy: { type: "string", enum: ["assign", "roundRobin", "failover"] },
        credentials: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: str,
              label: strOrNull,
              config: loose,
              secrets: loose, // { <id hồ sơ>: { tên: "enc:v1:…" } }
              senders: strArr,
              users: strArr, // "*" = mọi member
              shareable: bool, // cho phép gán >1 user – mặc định false khi khởi tạo, bật mới có hiệu lực
            },
            required: ["id", "config", "secrets", "senders", "users", "shareable"],
            additionalProperties: false,
          },
        },
        settings: loose,
        overrides: loose,
        fingerprint: str,
        pending: strOrNull,
        mergedFrom: strArr,
      },
      required: [
        "label",
        "host",
        "spec",
        "authProfiles",
        "endpoints",
        "links",
        "config",
        "credentialPolicy",
        "credentials",
        "fingerprint",
      ],
      additionalProperties: false,
    },
    changelog: [
      { version: "0.1.0", date: "2026-12-10", note: "tách connector thành document riêng (§10.12a)" },
      {
        version: "0.2.0",
        date: "2026-12-11",
        note: "1 host, authProfiles, endpoint.path + auth, links (§10.12b)",
      },
      {
        version: "0.3.0",
        date: "2026-12-11",
        note:
          "account.shareable; SIP: 1 domain = 1 connector, account.config.extension bắt buộc (cho phép rỗng)",
      },
      {
        version: "0.4.0",
        date: "2026-12-11",
        note:
          "đổi accounts → credentials (+ secrets, credentialPolicy); SIP: 1 connector = 1 (PBX websocket, domain)",
      },
    ],
    rules: (v, path) => {
      const errs: string[] = [];
      const accs = (v.credentials ?? []) as {
        id: string;
        users?: string[];
        shareable?: boolean;
        config?: Record<string, unknown>;
      }[];
      const isSip = ((v.authProfiles ?? []) as { type?: string }[]).some((p) => p.type === "sip");
      accs.forEach((a, i) => {
        if (!a.shareable && (a.users ?? []).length > 1) {
          errs.push(`${path}.credentials[${i}]: gán ${a.users!.length} user nhưng shareable = false`);
        }
        if (isSip && typeof a.config?.extension !== "string") {
          errs.push(
            `${path}.credentials[${i}].config.extension: SIP bắt buộc có máy nhánh (chuỗi, cho phép rỗng)`,
          );
        }
      });
      if (isSip && typeof (v.config as Record<string, unknown> | undefined)?.domain !== "string") {
        errs.push(`${path}.config.domain: connector SIP bắt buộc có domain (1 domain = 1 connector)`);
      }
      return errs;
    },
  },
  integrator: {
    kind: "integrator",
    version: "0.3.0",
    jsonSchema: {
      type: "object",
      properties: {
        name: str,
        description: strOrNull,
        isActive: bool,
        isDefault: bool,
        members: strArr,
        connectors: strArr,
        iframe: {
          type: "object",
          properties: {
            tabs: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: strOrNull,
                  uses: strArr,
                  script: strOrNull,
                  layout: anyVal,
                  legacySteps: anyVal, // dataFunction / handleCreate / handleTicket cũ
                },
                required: ["uses"],
                additionalProperties: false,
              },
            },
          },
          required: ["tabs"],
          additionalProperties: false,
        },
        hooks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              trigger: {
                type: "object",
                properties: {
                  on: {
                    type: "string",
                    enum: ["callStarted", "callEnded", "incoming", "smsSent", "phonepad", "iframeLoaded"],
                  },
                  delayMs: num,
                },
                required: ["on"],
                additionalProperties: false,
              },
              actions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    type: { type: "string", enum: ["call", "sms", "iframe.open", "newTab", "callApi"] },
                    connector: str,
                    endpoint: str,
                    link: str,
                    legacySteps: anyVal,
                  },
                  required: ["type"],
                  additionalProperties: false,
                },
              },
            },
            required: ["trigger", "actions"],
            additionalProperties: false,
          },
        },
        webScan: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: str,
              hosts: strArr,
              paths: strArr,
              selectors: strArr,
              markClass: strOrNull,
              autoDetect: bool,
              actions: strArr,
              userInfo: anyVal,
            },
            required: ["id", "hosts", "paths", "selectors", "actions"],
            additionalProperties: false,
          },
        },
        callerName: anyVal,
        bundle: anyVal,
      },
      required: ["name", "isActive", "members", "connectors", "iframe", "hooks", "webScan"],
      additionalProperties: false,
    },
    changelog: [
      {
        version: "0.1.0",
        date: "2026-12-10",
        note: "integrator mặc định mỗi tenant, connector nằm trong mảng",
      },
      { version: "0.2.0", date: "2026-12-10", note: "connector tách thành kind riêng (§10.12a)" },
      {
        version: "0.3.0",
        date: "2026-12-11",
        note: "hooks = trigger + actions, iframe.legacySteps, webScan (§10.12b)",
      },
    ],
  },
  // chưa duyệt ánh xạ → 0.x (chưa ổn định)
  callcenter: {
    kind: "callcenter",
    version: "0.1.0",
    jsonSchema: loose,
    changelog: [{ version: "0.1.0", date: "2026-12-10", note: "P0 – chờ P2" }],
  },
  user: {
    kind: "user",
    version: "0.1.0",
    jsonSchema: loose,
    changelog: [{ version: "0.1.0", date: "2026-12-10", note: "P0 – chờ P2" }],
  },
  call: {
    kind: "call",
    version: "0.1.0",
    jsonSchema: loose,
    changelog: [{ version: "0.1.0", date: "2026-12-10", note: "job đợt – chờ duyệt" }],
  },
  agentLog: {
    kind: "agentLog",
    version: "0.2.0",
    jsonSchema: {
      type: "object",
      properties: {
        idAgent: str,
        status: { type: "string", enum: ["online", "offline", "dnd", "break", "silent"] },
        device: { type: ["string", "null"], enum: ["web", "mobile", "android", "ios", null] },
        note: strOrNull,
      },
      required: ["idAgent", "status", "device", "note"],
      additionalProperties: false,
    },
    changelog: [
      { version: "0.1.0", date: "2026-12-10", note: "job đợt – bảo lưu P1" },
      {
        version: "0.2.0",
        date: "2026-12-11",
        note: "chuyển agentLogs_<cc>: idAgent, status, device, note (chờ duyệt)",
      },
    ],
  },
};

export const major = (v: string) => Number(v.split(".")[0]);

/** schema của kind (ném lỗi nếu kind chưa đăng ký → không ghi được dữ liệu không có schema) */
export function schemaOf(kind: string): KindSchema {
  const s = SCHEMAS[kind];
  if (!s) throw new Error(`kind "${kind}" chưa có trong src/schema/registry.ts`);
  return s;
}

/** khoá payload theo MAJOR: 1.x → "v1"; 0.x dùng "v1" (chưa ổn định nhưng cùng khoá để không phải đổi tên khi lên 1.0.0) */
export const payloadKey = (s: KindSchema) => `v${Math.max(1, major(s.version))}`;

/** validate theo jsonSchema + rules nghiệp vụ của kind */
export function checkKind(kind: string, value: Record<string, unknown>): string[] {
  const s = schemaOf(kind), path = payloadKey(s);
  const errs = validate(value, s.jsonSchema, path);
  return errs.length || !s.rules ? errs : s.rules(value, path);
}

/** kiểm tra kiểu theo jsonSchema (tối giản: type, required, properties, items, additionalProperties, enum) */
export function validate(value: unknown, schema: JsonSchema, path = "v1"): string[] {
  const errs: string[] = [];
  const t = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  if (schema.type) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!allowed.includes(t)) return [`${path}: cần ${allowed.join("|")}, nhận ${t}`];
  }
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${path}: giá trị ngoài enum`);
  if (t === "array" && schema.items) {
    (value as unknown[]).forEach((x, i) => errs.push(...validate(x, schema.items!, `${path}[${i}]`)));
  }
  if (t === "object") {
    const o = value as Record<string, unknown>;
    for (const r of schema.required ?? []) if (o[r] === undefined) errs.push(`${path}.${r}: bắt buộc`);
    for (const [k, v] of Object.entries(o)) {
      const p = schema.properties?.[k];
      if (p) errs.push(...validate(v, p, `${path}.${k}`));
      else if (schema.additionalProperties === false) errs.push(`${path}.${k}: trường lạ (cần tăng MINOR)`);
    }
  }
  return errs;
}

// ---------------------------------------------------------------- sharding (duyệt 2026-12-10 – note.md §10.8)

export const BUCKETS = 1024;

/** _m.bucket = FNV-1a(tenant|kind|key) % 1024 – không đổi sau khi tạo; shard key L2 cho giao dịch, chia việc song song */
export function bucketOf(tenant: string, kind: string, key: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(`${tenant}|${kind}|${key}`)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % BUCKETS;
}
