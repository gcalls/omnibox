// P3 · third-party-service → hệ thống tích hợp (note.md §10.12, chốt 2026-12-10)
//   template (+ endpoint có idTemplate)          → global_config kind template, key "<name>@1.0.0"
//   integrator + hubspot/nhanh/vietguy/sapo/mio/nexmo/fpt (theo tenant)
//                                                → <t>_config kind integrator, key "default" (1 integrator/tenant,
//                                                  mỗi bản ghi cũ = 1 connector, mọi agent hợp lệ là member)
// Chưa làm ở bước này: sipAccount_ (bước call), clickToCall (bước call).
// Bí mật: mọi giá trị trong fields/token/get_token_fields/collection nhà cung cấp → "enc:v1:…" (tất định, §crypto).
import type { Doc } from "../db/store.ts";
import { GLOBAL } from "../db/naming.ts";
import { Secrets } from "../crypto.ts";
import { type Mapped, registerMapper } from "./run.ts";
import { legacyRef } from "./mappers.ts";
import { BITRIX24_TEMPLATE } from "./templates/bitrix24.ts";
import { P3_EXCLUDED_INTEGRATORS, P3_EXCLUDED_PROVIDERS } from "./p3_exclude.ts";

const alive = (d: Doc) => d.deleted !== true;
const s = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
/** trường tự do có thể chứa token (vd. description ghi "pat-na1-…") → che trước khi dùng làm nhãn */
const redact = (v: string | null) =>
  v === null
    ? null
    : v.replace(/pat-[A-Za-z0-9-]+/gi, "‹che›").replace(/\b(Bearer|Basic)\s+\S+/gi, "$1 ‹che›")
      .replace(/\b[A-Za-z0-9_\-+/=]{24,}\b/g, "‹che›");
const ms = (v: unknown) =>
  typeof v === "number" ? v : typeof v === "string" && !isNaN(Date.parse(v)) ? Date.parse(v) : undefined;

/** tham số không bí mật (cấu hình hiển thị/ánh xạ) – còn lại coi là bí mật */
const NON_SECRET =
  /^(host|domain|crmUrl|url|portalId|tenant|tenant_id|region|storeId|idShop|defaultQueueId|from|brand|Brandname|BrandName|channel|msg_type|sms_type|scope|grant_type|Content-Type|SmsId|idUserBitrix|owner_id_missed|pbxRecordHost|account|extension|destination|color|delay|activated|checkIncoming|content|.*Field|secondaryPhone.*|ticket.*)$/;
const isSecret = (name: string) => !NON_SECRET.test(name);

const OP: Record<string, "read" | "write" | "auth"> = {
  get_data: "read",
  post_data: "write",
  auth: "auth",
  send_sms: "write",
};

/** endpoint cũ → endpoint mới: giữ nguyên trường, thêm op/transport, bỏ khoá liên kết cũ */
function endpointOf(e: Doc): Record<string, unknown> {
  const {
    _id,
    _v,
    idTemplate: _t,
    integrator: _i,
    templateName: _n,
    deleted: _d,
    createdAt: _c,
    type,
    ...rest
  } = e;
  const legacyType = s(type);
  const op = OP[legacyType ?? ""] ?? (String(e.method ?? "GET").toUpperCase() === "GET" ? "read" : "write");
  return {
    ...rest,
    name: String(e.name ?? _id),
    op,
    method: s(e.method),
    url: s(e.url),
    transport: "relay",
    legacyType,
    legacyId: String(_id),
  };
}

function authOf(parameters: unknown, endpoints: Record<string, unknown>[]) {
  const p = parameters && typeof parameters === "object" ? parameters as Record<string, unknown> : {};
  return {
    method: "custom",
    parameters: Object.entries(p).map(([name, where]) => ({
      name,
      in: s(where),
      label: null,
      secret: isSecret(name),
      exposure: "server" as const,
    })),
    endpoint: (endpoints.find((e) => e.op === "auth")?.name as string | undefined) ?? null,
  };
}

// ---------------------------------------------------------------- template
let epByTemplate = new Map<string, Doc[]>();
registerMapper({
  source: "third-party-service.template",
  collections: () => Promise.resolve(["template"]),
  async prepare(db) {
    epByTemplate = new Map();
    for (const e of await db("third-party-service").coll("endpoint").find({})) {
      if (!alive(e) || !e.idTemplate) continue;
      const k = String(e.idTemplate);
      epByTemplate.set(k, [...(epByTemplate.get(k) ?? []), e]);
    }
  },
  map(t): Mapped[] {
    const name = String(t.name);
    const endpoints = (epByTemplate.get(String(t._id)) ?? []).map(endpointOf)
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const type = String(t.type ?? "").toLowerCase();
    const provides = type === "sms" ? ["sms"] : [];
    const sms = endpoints.find((e) => e.legacyType === "send_sms") ?? endpoints.find((e) => e.op === "write");
    const cc = s(t.idCallcenter);
    return [{
      type: "config",
      tenant: GLOBAL,
      kind: "template",
      key: `${name}@1.0.0`,
      _id: String(t._id),
      data: {
        name,
        version: "1.0.0",
        family: name.replace(/selfhost(ed)?$|v\d+$/i, "") || name,
        edition: /selfhost/i.test(name) ? "selfhosted" : "cloud",
        label: s(t.label),
        description: s(t.description),
        market: {
          publisher: "gcalls",
          visibility: !cc || cc === "all" ? "public" : "private",
          tenants: !cc || cc === "all" ? [] : [cc],
          status: alive(t) ? "published" : "deprecated",
        },
        auth: authOf(t.parameters, endpoints),
        endpoints,
        provides,
        channels: provides.includes("sms") && sms ? { sms: { endpoint: sms.name } } : {},
        tab: t.iframe === true || t.info === true ? { label: s(t.label) ?? name, script: null } : null,
        hardParams: t.hardParams ?? null,
      },
      legacy: legacyRef(t, "third-party-service", "template"),
      archived: !alive(t),
      createdAt: ms(t.createdAt),
    }];
  },
});

// ---------------------------------------------------------------- integrator mặc định theo tenant
const PROVIDERS = ["hubspot", "nhanh", "vietguy", "sapo", "mio", "nexmo", "fpt"];
const PROVIDER_SKIP = new Set(["_id", "_v", "idCallcenter", "createdAt", "updatedAt", "deleted"]);

interface Bucket {
  connectors: Record<string, unknown>[];
  tabs: Record<string, unknown>[];
  hooks: Record<string, unknown>[];
  createdAt?: number;
}
let secrets: Secrets | undefined;
let tenants = new Set<string>();
let members = new Map<string, string[]>();
let tplById = new Map<string, Doc>();
let tplNames = new Set<string>();
let legacyEps: Doc[] = [];
let epByTemplateAll = new Map<string, Doc[]>();
let buckets = new Map<string, Bucket>();
let rep: Record<string, number> = {};
const inc = (k: string, n = 1) => (rep[k] = (rep[k] ?? 0) + n);

async function enc(obj: Record<string, unknown>, ctx: string) {
  const config: Record<string, unknown> = {}, credentials: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    if (!isSecret(k)) config[k] = v;
    else {
      credentials[k] = await secrets!.encryptDet(
        typeof v === "string" ? v : JSON.stringify(v),
        `${ctx}|${k}`,
      );
    }
  }
  return { config, credentials };
}

/** endpoint kiểu cũ (không idTemplate) của nhóm `integrator`; trùng tên nhiều dạng → chọn theo host, không được thì giữ cả (#k) */
function inlineEndpoints(group: string, host: string | null) {
  const byName = new Map<string, Doc[]>();
  for (const e of legacyEps.filter((e) => e.integrator === group)) {
    const k = String(e.name);
    byName.set(k, [...(byName.get(k) ?? []), e]);
  }
  const out: Record<string, unknown>[] = [];
  for (const [name, list] of [...byName].sort(([a], [b]) => a.localeCompare(b))) {
    const shapes = new Map(list.map((e) => [JSON.stringify(endpointOf({ ...e, _id: "" })), e]));
    let picked = [...shapes.values()];
    if (picked.length > 1 && host) {
      const h = picked.filter((e) => String(e.url ?? "").includes(host));
      if (h.length === 1) picked = h;
    }
    if (picked.length > 1) inc("endpoint trùng tên nhiều dạng (giữ cả, đặt #k)");
    picked.forEach((e, i) =>
      out.push({ ...endpointOf(e), name: picked.length > 1 ? `${name}#${i + 1}` : name })
    );
  }
  return out;
}

function bucket(t: string) {
  if (!buckets.has(t)) buckets.set(t, { connectors: [], tabs: [], hooks: [] });
  return buckets.get(t)!;
}

registerMapper({
  source: "third-party-service.integrator",
  collections: () => Promise.resolve(["integrator", ...PROVIDERS]),
  async prepare(db) {
    secrets = new Secrets(Deno.env.get("ENCRYPTION_KEY") ?? "");
    buckets = new Map();
    rep = {};
    const us = db("user-service"), tp = db("third-party-service");
    const validUsers = new Set((await db("access-service").coll("user").find({})).map((u) => String(u._id)));
    tenants = new Set();
    members = new Map();
    for (const coll of await us.listCollections()) {
      if (!coll.startsWith("agent_") || coll.length <= 6) continue;
      const t = coll.slice(6);
      tenants.add(t);
      members.set(
        t,
        (await us.coll(coll).find({})).filter((a) => alive(a) && validUsers.has(String(a._id)))
          .map((a) => String(a._id)).sort(),
      );
    }
    const tpls = await tp.coll("template").find({});
    tplById = new Map(tpls.map((t) => [String(t._id), t]));
    tplNames = new Set(tpls.map((t) => String(t.name)));
    const eps = (await tp.coll("endpoint").find({})).filter(alive);
    legacyEps = eps.filter((e) => !e.idTemplate);
    epByTemplateAll = new Map();
    for (const e of eps.filter((e) => e.idTemplate)) {
      const k = String(e.idTemplate);
      epByTemplateAll.set(k, [...(epByTemplateAll.get(k) ?? []), e]);
    }
  },
  async map(d, coll) {
    const t = String(d.idCallcenter ?? "");
    if (!alive(d)) return inc(`${coll}: đã xoá → bỏ`), [];
    if (!tenants.has(t)) return inc(`${coll}: tenant ngoài 26 → bỏ`), [];
    const b = bucket(t);
    const c = ms(d.createdAt);
    if (c !== undefined) b.createdAt = Math.min(b.createdAt ?? c, c);

    if (coll !== "integrator" && P3_EXCLUDED_PROVIDERS[`${coll}:${t}`]) {
      return inc(`${coll}: loại theo p3_exclude`), [];
    }
    if (coll !== "integrator") {
      // collection nhà cung cấp: engine nằm trong m-integrate-service (lib/<coll>.js) → spec.inline + engine
      const id = `${coll}:${d._id}`;
      const fields = Object.fromEntries(Object.entries(d).filter(([k]) => !PROVIDER_SKIP.has(k)));
      const { config, credentials } = await enc(fields, `${t}|${id}`);
      b.connectors.push({
        id,
        label: coll,
        spec: { inline: { name: coll, engine: `m-integrate-service/${coll}` }, from: null },
        config: {},
        accounts: [{ id: "default", label: null, config, credentials, users: ["*"] }],
        settings: {},
        overrides: {},
      });
      inc(`connector từ ${coll}`);
      return [];
    }

    // integrator cũ → connector
    const id = String(d._id);
    if (P3_EXCLUDED_INTEGRATORS[id]) return inc("integrator loại theo p3-health (DNS không còn)"), [];
    const tpl = d.idTemplate ? tplById.get(String(d.idTemplate)) : undefined;
    const tplName = tpl
      ? String(tpl.name)
      : s(d.templateName) && tplNames.has(String(d.templateName))
      ? String(d.templateName)
      : null;
    const group = s(d.integrator);
    // §10.12 (chốt 2026-12-10): template chỉ để khai báo nhanh – connector luôn CHÉP auth + endpoints (spec.inline),
    // spec.from ghi nguồn gốc; xoá/sửa template không ảnh hưởng connector đang chạy.
    const tplEps = tpl ? (epByTemplateAll.get(String(tpl._id)) ?? []).map(endpointOf) : [];
    const spec = tplName
      ? {
        inline: {
          name: tplName,
          engine: null,
          auth: authOf(tpl?.parameters, tplEps),
          endpoints: tplEps.sort((a, b) => String(a.name).localeCompare(String(b.name))),
        },
        from: `${tplName}@1.0.0`,
      }
      : {
        inline: {
          name: group ?? id,
          engine: null,
          auth: authOf(
            d.fields ? Object.fromEntries(Object.keys(d.fields as object).map((k) => [k, null])) : {},
            [],
          ),
          endpoints: group ? inlineEndpoints(group, s(d.host)) : [],
        },
        from: null,
      };
    inc(tplName ? "connector chép từ template" : "connector tuỳ biến (không template)");
    const secretSrc: Record<string, unknown> = { ...(d.fields as Record<string, unknown> ?? {}) };
    if (s(d.token)) secretSrc.token = d.token;
    if (d.get_token_fields && typeof d.get_token_fields === "object") {
      for (const [k, v] of Object.entries(d.get_token_fields as Record<string, unknown>)) {
        secretSrc[`get_token_fields.${k}`] = v;
      }
    }
    const { config, credentials } = await enc(secretSrc, `${t}|${id}`);
    const info = d.info && typeof d.info === "object" ? d.info as Record<string, unknown> : {};
    const {
      dataFunction,
      logFunction,
      preLogFunction,
      smsFunction,
      handleCreate,
      handleTicket,
      ...restInfo
    } = info;
    b.connectors.push({
      id,
      label: redact(s(d.description)) ?? tplName ?? group,
      spec,
      config: s(d.host) ? { host: d.host } : {},
      accounts: [{ id: "default", label: null, config, credentials, users: ["*"] }],
      settings: {
        ...restInfo,
        ...(typeof d.info === "string" || typeof d.info === "boolean" ? { info: d.info } : {}),
        ...(d.replace_field_names !== undefined ? { replace_field_names: d.replace_field_names } : {}),
      },
      overrides: {},
    });
    const actions = [
      ...(Array.isArray(handleCreate) ? [{ kind: "create", steps: handleCreate }] : []),
      ...(Array.isArray(handleTicket) ? [{ kind: "ticket", steps: handleTicket }] : []),
    ];
    if (d.iframe || Array.isArray(dataFunction) || actions.length) {
      b.tabs.push({
        label: redact(s(d.description)) ?? tplName ?? group,
        uses: [id],
        script: null,
        layout: d.iframe ?? null,
        steps: dataFunction ?? null,
        actions: actions.length ? actions : null,
      });
      inc("tab iframe");
    }
    for (
      const [on, steps] of [["callStarted", preLogFunction], ["callEnded", logFunction], [
        "smsSent",
        smsFunction,
      ]]
    ) {
      if (Array.isArray(steps) && steps.length) b.hooks.push({ on, connector: id, steps }), inc(`hook ${on}`);
    }
    return [];
  },
  finalize(): Mapped[] {
    const out: Mapped[] = [];
    for (const [t, b] of [...buckets].sort(([a], [z]) => a.localeCompare(z))) {
      b.connectors.sort((x, y) => String(x.id).localeCompare(String(y.id)));
      out.push({
        type: "config",
        tenant: t,
        kind: "integrator",
        key: "default",
        _id: "integrator-default",
        data: {
          name: "Mặc định",
          description: "gộp từ third-party-service khi chuyển dữ liệu (§10.12)",
          isActive: true,
          isDefault: true,
          members: members.get(t) ?? [],
          connectors: b.connectors,
          iframe: { tabs: b.tabs },
          hooks: b.hooks,
          callerName: null,
          bundle: null,
        },
        createdAt: b.createdAt,
      });
    }
    inc("tenant có integrator", out.length);
    inc("tenant không có tích hợp nào", [...tenants].filter((t) => !buckets.has(t)).length);
    return out;
  },
  report: () => ({ ...rep }),
});

// ---------------------------------------------------------------- template theo brand (chốt 2026-12-10)
// Template dựng tay từ dữ liệu cũ + tài liệu hãng (src/migrate/templates/*). Mapper "third-party-service.template"
// ở trên (theo tên template cũ) không còn dùng – sẽ bỏ khi viết lại mapper P3 theo quy tắc mới.
const CURATED = [BITRIX24_TEMPLATE];
registerMapper({
  source: "curated.template",
  collections: () => Promise.resolve([]),
  map: () => [],
  finalize: (): Mapped[] =>
    CURATED.map((t) => ({
      type: "config",
      tenant: GLOBAL,
      kind: "template",
      key: `${t.name}@${t.version}`,
      _id: `template-${t.name}@${t.version}`,
      data: t as unknown as Record<string, unknown>,
    })),
  report: () => ({ "template dựng tay": CURATED.length }),
});
