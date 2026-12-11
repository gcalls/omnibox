// P3 · third-party-service → hệ thống tích hợp (note.md §10.12a, chốt 2026-12-10)
//   template dựng tay theo brand (src/migrate/templates/*)  → global_config kind template "<name>@<ver>"
//   integrator cũ + collection nhà cung cấp                  → <t>_config kind connector (1 ngữ cảnh xác thực)
//                                                            + kind integrator "default" (members, connectors[key])
// Chưa làm ở bước này: sipAccount_, clickToCall (bước call); nâng pipedrive v2 (bước template).
// Bí mật: fields/token/get_token_fields/collection nhà cung cấp → "enc:v1:…" (tất định); fingerprint dùng HMAC.
import type { Doc } from "../db/store.ts";
import { GLOBAL } from "../db/naming.ts";
import { Secrets } from "../crypto.ts";
import { type Mapped, registerMapper } from "./run.ts";
import { legacyRef } from "./mappers.ts";
import { BITRIX24_TEMPLATE } from "./templates/bitrix24.ts";
import { P3_EXCLUDED_INTEGRATORS, P3_EXCLUDED_PROVIDERS } from "./p3_exclude.ts";
import { connectorFingerprint } from "../integrations/fingerprint.ts";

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

// ---------------------------------------------------------------- connector + integrator (§10.12a, chốt 2026-12-10)
//   connector  = 1 ngữ cảnh xác thực (1 integrator cũ) – bỏ p3_exclude; gộp bản trùng hệt (host đã thay biến +
//                định dạng + credential) → hosts/senders/mergedFrom; cùng org (định danh) khác credential → account mới
//   integrator = "default" / tenant: members (agent hợp lệ), connectors [key], tab (dedup), hook
//   nhà cung cấp thế hệ 1: vietguy/fpt/nexmo → sender (+ account dự phòng nếu credential khác); hubspot → bỏ
//   (hapikey ngừng 2022-11-30); mio → custom connector; sapo/nhanh → P3_EXCLUDED_PROVIDERS
const RENAME: Record<string, string> = {
  pages: "pancake",
  myfreshworks: "freshworks",
  mysapo: "sapo",
  mysapogo: "sapogo",
  thuanphong: "bitrix24",
  bitrix: "bitrix24",
  bitrixselfhost: "bitrix24",
};
const CUSTOM = new Set(["salesforce", "gosu", "icanread", "api", "dynamics", "odoo"]);
const PENDING = new Set(["gcalls"]);
const ORG_FIELDS = /^(domain|portalId|tenant|tenant_id|storeId|crmUrl|url)$/;
const SENDER = /^(from|brand|Brandname|BrandName|sender)$/;
const INVIS = /[​-‍﻿]/g;
const PROVIDERS = ["vietguy", "fpt", "nexmo", "hubspot", "mio", "sapo", "nhanh"];
const PROV_BRAND: Record<string, string> = { vietguy: "vietguys", fpt: "fpt", nexmo: "nexmo" };
// tên trường thế hệ 1 → thế hệ 2 (để so credential)
const ALIAS: Record<string, string> = {
  account: "u",
  password: "pwd",
  apikey: "api_key",
  apisecret: "api_secret",
};

const normUrl = (u: string) =>
  u.replace(INVIS, "").replace(/\{\{\s*([\w.-]+)\s*\}\}/g, "{$1}").replace(/\{\s*([\w.-]+)\s*\}/g, "{$1}");
const hostOf = (url: string) => {
  const m = normUrl(url).match(/^(https?:\/\/[^/?#]+|\{[\w.-]+\}[^/?#]*)/i);
  return m ? m[1].toLowerCase() : "";
};
function brandOfHost(host: string, fallback: string) {
  const bare = host.replace(/^https?:\/\//, "").replace(/:\d+$/, "");
  const labels = bare.slice(bare.lastIndexOf("}") + 1).replace(/^[.-]/, "").split(".").filter(Boolean);
  if (labels.length < 2) return fallback;
  const sld = ["com", "net", "org", "edu", "gov"].includes(labels[labels.length - 2]) && labels.length >= 3
    ? labels[labels.length - 3]
    : labels[labels.length - 2];
  return ({ hubapi: "hubspot", zohoapis: "zoho", force: "salesforce" } as Record<string, string>)[sld] ?? sld;
}
/** host trang nhúng callbox (integrator.host cũ) → tên miền cho whitelist */
const pageHost = (v: unknown) =>
  typeof v === "string" && v.trim()
    ? v.replace(INVIS, "").trim().replace(/^https?:\/\//i, "").replace(/[/?#].*$/, "").toLowerCase()
    : null;
const sha = async (x: unknown) => {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

/** pipedrive: v1 persons/deals/activities hết hỗ trợ 2026-08-01; /persons/find đã gỡ (nâng v2 ở bước template) */
function endpointStatus(brand: string, url: string): { status: string; replacement: string | null } {
  if (brand === "pipedrive") {
    if (/\/persons\/find/.test(url)) return { status: "dead", replacement: "GET /api/v2/persons/search" };
    if (/\/v1\/(persons|deals|activities)(\/|\?|$)/.test(url)) {
      return { status: "eol", replacement: "API v2" };
    }
  }
  return { status: "active", replacement: null };
}

interface Acc {
  id: string;
  label: string | null;
  config: Record<string, unknown>;
  credentials: Record<string, unknown>;
  plain: Record<string, unknown>; // credential gốc – chỉ trong RAM để tính fingerprint
  senders: Set<string>;
  users: string[];
}
interface Conn {
  key: string;
  tenant: string;
  label: string;
  from: string | null;
  inline: Record<string, unknown>;
  resolved: string[];
  config: Record<string, unknown>;
  hosts: Set<string>;
  accounts: Acc[];
  settings: Record<string, unknown>;
  pending: string | null;
  mergedFrom: string[];
  exact: string;
  orgKey: string;
  oldName: string;
  createdAt?: number;
  legacy?: ReturnType<typeof legacyRef>;
}
interface Tab {
  label: string | null;
  uses: string[];
  script: null;
  layout: unknown;
  steps: unknown;
  actions: unknown;
}
let secrets: Secrets | undefined;
let members = new Map<string, string[]>();
let tplById = new Map<string, Doc>();
let epsAll: Doc[] = [];
let conns: Conn[] = [];
let tabs = new Map<string, Map<string, Tab>>(); // tenant → hash → tab
let hooks = new Map<string, Map<string, Record<string, unknown>>>();
let provs: { coll: string; d: Doc }[] = [];
let rep: Record<string, number> = {};
const inc = (k: string, n = 1) => (rep[k] = (rep[k] ?? 0) + n);

async function encAll(obj: Record<string, unknown>, ctx: string) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    out[k] = await secrets!.encryptDet(typeof v === "string" ? v : JSON.stringify(v), `${ctx}|${k}`);
  }
  return out;
}

async function addTabsHooks(t: string, key: string, label: string, d: Doc) {
  const info = d.info && typeof d.info === "object" ? d.info as Record<string, unknown> : {};
  const actions = [
    ...(Array.isArray(info.handleCreate) ? [{ kind: "create", steps: info.handleCreate }] : []),
    ...(Array.isArray(info.handleTicket) ? [{ kind: "ticket", steps: info.handleTicket }] : []),
  ];
  if (d.iframe || Array.isArray(info.dataFunction) || actions.length) {
    const tab: Tab = {
      label,
      uses: [key],
      script: null,
      layout: d.iframe ?? null,
      steps: info.dataFunction ?? null,
      actions: actions.length ? actions : null,
    };
    if (!tabs.has(t)) tabs.set(t, new Map());
    tabs.get(t)!.set(await sha({ ...tab, label: null }), tab);
  }
  for (
    const [on, steps] of [["callStarted", info.preLogFunction], ["callEnded", info.logFunction], [
      "smsSent",
      info.smsFunction,
    ]] as const
  ) {
    if (!Array.isArray(steps) || !steps.length) continue;
    if (!hooks.has(t)) hooks.set(t, new Map());
    const hk = { on, connector: key, steps };
    hooks.get(t)!.set(await sha(hk), hk);
  }
}

registerMapper({
  source: "third-party-service.integrator",
  collections: () => Promise.resolve(["integrator", ...PROVIDERS]),
  async prepare(db) {
    secrets = new Secrets(Deno.env.get("ENCRYPTION_KEY") ?? "");
    conns = [];
    tabs = new Map();
    hooks = new Map();
    provs = [];
    rep = {};
    const us = db("user-service"), tp = db("third-party-service");
    const validUsers = new Set((await db("access-service").coll("user").find({})).map((u) => String(u._id)));
    members = new Map();
    for (const coll of await us.listCollections()) {
      if (!coll.startsWith("agent_") || coll.length <= 6) continue;
      members.set(
        coll.slice(6),
        (await us.coll(coll).find({})).filter((a) => alive(a) && validUsers.has(String(a._id)))
          .map((a) => String(a._id)).sort(),
      );
    }
    tplById = new Map((await tp.coll("template").find({})).map((t) => [String(t._id), t]));
    epsAll = (await tp.coll("endpoint").find({})).filter(alive);
  },
  async map(d, coll) {
    const t = String(d.idCallcenter ?? "");
    if (!alive(d)) return inc(`${coll}: đã xoá → bỏ`), [];
    if (!members.has(t)) return inc(`${coll}: tenant ngoài danh sách → bỏ`), [];
    if (coll !== "integrator") {
      if (P3_EXCLUDED_PROVIDERS[`${coll}:${t}`]) return inc(`${coll}: loại theo p3_exclude`), [];
      provs.push({ coll, d }); // xử lý sau khi có đủ connector (finalize)
      return [];
    }
    const id = String(d._id);
    if (P3_EXCLUDED_INTEGRATORS[id]) return inc("integrator: loại theo p3_exclude (host không còn)"), [];
    if (
      t === "r1Tlh85p@" &&
      /kynaforkids/i.test(
        JSON.stringify([
          d.integrator,
          d.description,
          d.idTemplate && tplById.get(String(d.idTemplate))?.name,
        ]),
      )
    ) {
      inc(
        `dò kynaforkids · ${id.slice(-4)} · template ${
          d.idTemplate ? tplById.get(String(d.idTemplate))?.name : "–"
        } · nhóm ${d.integrator ?? "–"}`,
      );
    }

    const tpl = d.idTemplate ? tplById.get(String(d.idTemplate)) : undefined;
    const oldName = tpl ? String(tpl.name) : String(d.integrator ?? id);
    const mine = tpl
      ? epsAll.filter((e) => String(e.idTemplate ?? "") === String(d.idTemplate))
      : d.integrator
      ? epsAll.filter((e) => !e.idTemplate && e.integrator === d.integrator)
      : [];
    const fields = (d.fields ?? {}) as Record<string, unknown>;
    const pub = Object.fromEntries(Object.entries(fields).filter(([k]) => !isSecret(k) && !SENDER.test(k)));
    const senders = Object.entries(fields).filter(([k, v]) => SENDER.test(k) && v).map(([, v]) => String(v));
    const plain: Record<string, unknown> = Object.fromEntries(
      Object.entries(fields).filter(([k, v]) => isSecret(k) && v !== "" && v != null),
    );
    if (s(d.token)) plain.token = d.token;
    if (d.get_token_fields && typeof d.get_token_fields === "object") {
      for (const [k, v] of Object.entries(d.get_token_fields as Record<string, unknown>)) {
        plain[`get_token_fields.${k}`] = v;
      }
    }

    const hostsTpl = [...new Set(mine.map((e) => hostOf(String(e.url ?? ""))))];
    let brand = hostsTpl.find(Boolean) ? brandOfHost(hostsTpl.find(Boolean)!, oldName) : oldName;
    brand = RENAME[brand] ?? brand;
    const from = !mine.length || CUSTOM.has(brand) || PENDING.has(brand) ? null : `${brand}@1.0.0`;
    const pending = PENDING.has(brand) ? "gcallsce" : null;
    const endpoints = mine.map((e): Record<string, unknown> => ({
      ...endpointOf(e),
      url: s(e.url) ? normUrl(String(e.url)) : null,
      ...endpointStatus(brand, String(e.url ?? "")),
    }))
      .sort((a, b) => `${a.name}|${a.legacyId}`.localeCompare(`${b.name}|${b.legacyId}`));
    // trong 1 connector không để 2 endpoint cùng tên khác định dạng
    const seen = new Map<string, number>();
    for (const e of endpoints) {
      const n = seen.get(String(e.name)) ?? 0;
      seen.set(String(e.name), n + 1);
      if (n) (e.name = `${e.name}~${n + 1}`), inc("endpoint trùng tên trong connector (đặt ~k)");
    }
    const resolved = hostsTpl.map((h) => h.replace(/\{([\w.-]+)\}/g, (m, k) => (pub[k] ? String(pub[k]) : m)))
      .sort();
    // connector chỉ UI (không host/endpoint/credential): phân biệt theo template cũ, tránh gộp nhầm các UI khác nhau
    const exact = await sha({
      ui: mine.length ? null : oldName,
      resolved,
      f: endpoints.map((e) => [e.method, e.url, e.parameters ?? null]),
      plain,
    });
    const identity = Object.entries(pub).filter(([k]) => ORG_FIELDS.test(k)).sort();
    const orgKey = identity.length || hostsTpl.some((h) => h.includes("{"))
      ? `${t}|${from ?? oldName}|${resolved.join(",")}|${JSON.stringify(identity)}`
      : `${t}|${id}`;
    const label = redact(s(d.description)) ?? oldName;
    const wl = pageHost(d.host);
    const c0 = ms(d.createdAt);

    const same = conns.find((c) => c.tenant === t && c.exact === exact);
    if (same) {
      same.mergedFrom.push(id);
      if (wl) same.hosts.add(wl);
      for (const v of senders) same.accounts[0].senders.add(v);
      await addTabsHooks(t, same.key, same.label, d);
      inc(
        `gộp trùng hệt · ${t} · ${same.label} (${same.oldName}) ← ${label} · ${id.slice(-4)} vào ${
          same.key.slice(-4)
        }`,
      );
      return inc("connector: gộp bản trùng hệt"), [];
    }
    const acc: Acc = {
      id: "default",
      label: null,
      config: {},
      credentials: await encAll(plain, `${t}|${id}`),
      plain,
      senders: new Set(senders),
      users: ["*"],
    };
    const org = conns.find((c) => c.orgKey === orgKey);
    if (org) {
      org.accounts.push({ ...acc, id: id, label, users: [] });
      org.mergedFrom.push(id);
      if (wl) org.hosts.add(wl);
      inc(`account cùng org · ${t} · ${org.label} ← ${label}`);
      await addTabsHooks(t, org.key, org.label, d);
      return inc("connector: thêm account cùng org"), [];
    }
    const {
      dataFunction: _a,
      logFunction: _b,
      preLogFunction: _c,
      smsFunction: _d,
      handleCreate: _e,
      handleTicket: _f,
      ...restInfo
    } = d.info && typeof d.info === "object" ? d.info as Record<string, unknown> : {};
    conns.push({
      key: id,
      tenant: t,
      label,
      from,
      inline: {
        name: from ? brand : oldName,
        engine: null,
        auth: authOf(
          tpl?.parameters ?? Object.fromEntries(Object.keys(fields).map((k) => [k, null])),
          endpoints,
        ),
        endpoints,
        provides: brand === "vietguys" || brand === "fpt" || brand === "nexmo" || brand === "infobip" ||
            brand === "gapone"
          ? ["sms"]
          : [],
        channels: {},
      },
      resolved,
      config: pub,
      hosts: new Set(wl ? [wl] : []),
      accounts: [acc],
      settings: {
        ...restInfo,
        ...(typeof d.info === "string" || typeof d.info === "boolean" ? { info: d.info } : {}),
        ...(d.replace_field_names !== undefined ? { replace_field_names: d.replace_field_names } : {}),
      },
      pending,
      mergedFrom: [id],
      exact,
      orgKey,
      oldName,
      createdAt: c0,
      legacy: legacyRef(d, "third-party-service", "integrator"),
    });
    inc(
      from
        ? "connector theo brand (from)"
        : pending
        ? "connector gcallsce ⏸"
        : mine.length
        ? "connector custom"
        : "connector chỉ UI",
    );
    if (!mine.length) {
      inc(
        `chỉ UI · ${t} · ${label} · template cũ: ${oldName} · info: ${
          Object.keys(d.info && typeof d.info === "object" ? d.info as object : {}).join(",") || "–"
        } · iframe: ${Array.isArray(d.iframe) ? d.iframe.length : d.iframe ? 1 : 0}`,
      );
    }
    await addTabsHooks(t, id, label, d);
    return [];
  },
  async finalize(): Promise<Mapped[]> {
    // nhà cung cấp thế hệ 1
    for (const { coll, d } of provs) {
      const t = String(d.idCallcenter);
      if (coll === "hubspot") {
        inc("hubspot thế hệ 1: bỏ (hapikey ngừng 2022-11-30)");
        inc(
          `hapikey bỏ · ${t} · doc ${String(d._id).slice(-4)} · connector hubspot của tenant: ${
            conns.filter((c) => c.tenant === t && c.from === "hubspot@1.0.0").map((c) => c.label).join(
              ", ",
            ) || "không có"
          }`,
        );
        continue;
      }
      const fields = Object.fromEntries(
        Object.entries(d).filter(([k]) =>
          !["_id", "_v", "idCallcenter", "createdAt", "updatedAt", "deleted"].includes(k)
        ),
      );
      if (coll === "mio") {
        const key = `mio-${d._id}`;
        const plain = Object.fromEntries(Object.entries(fields).filter(([k]) => isSecret(k)));
        conns.push({
          key,
          tenant: t,
          label: "mio",
          from: null,
          inline: {
            name: "mio",
            engine: "m-integrate-service/mio",
            auth: authOf(Object.fromEntries(Object.keys(fields).map((k) => [k, null])), []),
            endpoints: [],
            provides: [],
            channels: {},
          },
          resolved: [],
          config: Object.fromEntries(Object.entries(fields).filter(([k]) => !isSecret(k))),
          hosts: new Set(),
          accounts: [{
            id: "default",
            label: null,
            config: {},
            credentials: await encAll(plain, `${t}|${key}`),
            plain,
            senders: new Set(),
            users: ["*"],
          }],
          settings: {},
          pending: null,
          mergedFrom: [`mio:${d._id}`],
          exact: key,
          orgKey: key,
          oldName: "mio",
          createdAt: ms(d.createdAt),
          legacy: legacyRef(d, "third-party-service", "mio"),
        });
        inc("mio: custom connector mới");
        continue;
      }
      const target = conns.find((c) => c.tenant === t && c.from === `${PROV_BRAND[coll]}@1.0.0`);
      if (!target) {
        inc(`${coll}: không có connector cùng bên → bỏ`);
        continue;
      }
      const sender = s(d.brand) ?? s(d.from);
      const plain1: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) {
        if (isSecret(k) && !SENDER.test(k) && v !== "" && v != null) plain1[ALIAS[k] ?? k] = v;
      }
      const base = target.accounts[0].plain;
      const sameCred = Object.entries(plain1).every(([k, v]) =>
        base[k] === undefined || String(base[k]) === String(v)
      );
      if (sameCred) {
        if (sender) target.accounts[0].senders.add(sender);
        inc(`${coll}: gộp vào connector (thêm sender)`);
      } else {
        target.accounts.push({
          id: `gen1-${d._id}`,
          label: "thế hệ 1 (dự phòng)",
          config: {},
          credentials: await encAll(plain1, `${t}|${target.key}|gen1`),
          plain: plain1,
          senders: new Set(sender ? [sender] : []),
          users: [],
        });
        inc(`${coll}: credential khác → account dự phòng (users rỗng)`);
      }
      target.mergedFrom.push(`${coll}:${d._id}`);
    }

    const out: Mapped[] = [];
    for (const c of conns.sort((a, b) => `${a.tenant}|${a.key}`.localeCompare(`${b.tenant}|${b.key}`))) {
      const fingerprint = await connectorFingerprint(
        {
          // connector chỉ UI: không có host/endpoint → dùng tên làm "host" để fingerprint không đụng nhau
          hosts: (c.inline.endpoints as unknown[]).length ? c.resolved : [`ui:${c.inline.name}`],
          endpoints: c.inline.endpoints as Record<string, unknown>[],
          credentials: c.accounts.map((a) => a.plain),
        },
        (x) => secrets!.hmac(x),
      );
      out.push({
        type: "config",
        tenant: c.tenant,
        kind: "connector",
        key: c.key,
        _id: c.key,
        data: {
          label: c.label,
          spec: { from: c.from, inline: c.inline },
          config: c.config,
          hosts: [...c.hosts].sort(),
          accountPolicy: "assign",
          accounts: c.accounts.map((a) => ({
            id: a.id,
            label: a.label,
            config: a.config,
            credentials: a.credentials,
            senders: [...a.senders].sort(),
            users: a.users,
          })),
          settings: c.settings,
          overrides: {},
          fingerprint,
          pending: c.pending,
          mergedFrom: c.mergedFrom,
        },
        createdAt: c.createdAt,
        legacy: c.legacy,
      });
    }
    for (const [t, m] of [...members].sort(([a], [b]) => a.localeCompare(b))) {
      const keys = conns.filter((c) => c.tenant === t).map((c) => c.key).sort();
      if (!keys.length) {
        inc("tenant không có connector");
        continue;
      }
      out.push({
        type: "config",
        tenant: t,
        kind: "integrator",
        key: "default",
        _id: "integrator-default",
        data: {
          name: "Mặc định",
          description: "gộp từ third-party-service khi chuyển dữ liệu (§10.12a)",
          isActive: true,
          isDefault: true,
          members: m,
          connectors: keys,
          iframe: { tabs: [...(tabs.get(t)?.values() ?? [])] },
          hooks: [...(hooks.get(t)?.values() ?? [])],
          callerName: null,
          bundle: null,
        },
      });
    }
    inc("connector", conns.length);
    inc("integrator", out.filter((m) => m.kind === "integrator").length);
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
