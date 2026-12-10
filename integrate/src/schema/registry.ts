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
  // §10.12a: connector = 1 ngữ cảnh xác thực, document riêng trong <t>_config, unique fingerprint theo tenant
  connector: {
    kind: "connector",
    version: "0.1.0",
    jsonSchema: {
      type: "object",
      properties: {
        label: str,
        spec: {
          type: "object",
          properties: {
            from: strOrNull, // "<template>@<version>" đã chép từ đó – chỉ là nhãn để sửa hàng loạt; null = custom
            inline: {
              type: "object",
              properties: {
                name: str,
                engine: strOrNull, // vd. "m-integrate-service/mio" khi logic còn trong mã cũ
                auth: authSchema,
                endpoints: { type: "array", items: endpointSchema },
                provides: { type: "array", items: { type: "string", enum: ["call", "sms", "ott"] } },
                channels: loose,
              },
              required: ["name", "auth", "endpoints", "provides"],
              additionalProperties: false,
            },
          },
          required: ["from", "inline"],
          additionalProperties: false,
        },
        config: loose, // tham số không bí mật dùng chung (domain, portalId…) = định danh org
        hosts: strArr, // whitelist website: quét HTML tìm số → nút gọi/SMS
        accountPolicy: { type: "string", enum: ["assign", "roundRobin", "failover"] },
        accounts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: str,
              label: strOrNull,
              config: loose,
              credentials: loose, // { tên: "enc:v1:…" }
              senders: strArr, // brandname / số gửi (kênh sms, ott)
              users: strArr, // "*" = mọi member của integrator dùng connector này
            },
            required: ["id", "config", "credentials", "senders", "users"],
            additionalProperties: false,
          },
        },
        settings: loose, // kịch bản UI cũ (userInfo, cdrConfig, listOptions…)
        overrides: loose,
        fingerprint: str, // SHA256(host đã thay biến + tập định dạng endpoint + HMAC credential) – unique / tenant
        pending: strOrNull, // vd. "gcallsce"
        mergedFrom: strArr, // chỉ dữ liệu chuyển: id integrator / bản ghi cũ đã gộp vào connector này
      },
      required: ["label", "spec", "config", "hosts", "accountPolicy", "accounts", "fingerprint"],
      additionalProperties: false,
    },
    changelog: [{
      version: "0.1.0",
      date: "2026-12-10",
      note: "tách connector thành document riêng (§10.12a)",
    }],
  },
  integrator: {
    kind: "integrator",
    version: "0.2.0",
    jsonSchema: {
      type: "object",
      properties: {
        name: str,
        description: strOrNull,
        isActive: bool,
        isDefault: bool,
        members: strArr, // 1 user ↔ 1 integrator (unique multikey integrator_member)
        connectors: strArr, // key của kind connector cùng tenant
        iframe: {
          type: "object",
          properties: {
            tabs: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  label: strOrNull,
                  uses: strArr, // connector mà script của tab được gọi
                  script: strOrNull,
                  layout: anyVal,
                  steps: anyVal,
                  actions: anyVal,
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
              on: { type: "string", enum: ["callStarted", "callEnded", "smsSent", "resolveCaller"] },
              connector: str,
              steps: anyVal,
            },
            required: ["on", "connector"],
            additionalProperties: false,
          },
        },
        callerName: anyVal,
        bundle: anyVal,
      },
      required: ["name", "isActive", "members", "connectors", "iframe", "hooks"],
      additionalProperties: false,
    },
    changelog: [
      {
        version: "0.1.0",
        date: "2026-12-10",
        note: "integrator mặc định mỗi tenant, connector nằm trong mảng",
      },
      {
        version: "0.2.0",
        date: "2026-12-10",
        note: "connector tách thành kind riêng, integrator chỉ tham chiếu key (§10.12a)",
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
    version: "0.1.0",
    jsonSchema: loose,
    changelog: [{ version: "0.1.0", date: "2026-12-10", note: "job đợt – bảo lưu P1" }],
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
