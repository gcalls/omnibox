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

// ---------------------------------------------------------------- connector + integrator (§10.12b, chốt 2026-12-11)
//   connector  = proxy phía server tới ĐÚNG 1 host: endpoint dữ liệu của 1 integrator cũ được tách theo host;
//                endpoint xác thực (type auth, có thể ở host khác = SSO) chuyển vào authProfiles (kiểu `legacy`)
//   gộp: cùng host đã thay biến + định dạng + credential → 1 connector (mergedFrom); cùng org khác credential → account
//   integrator = "default" / tenant: members, connectors[key], iframe.tabs (theo template cũ của bước), hooks
//                (trigger + actions: callApi / newTab), webScan (renderTooltip + userInfo + host trang cũ)
//   UI không host (template mang tên khách) → KHÔNG là connector: iframe.tabs[].legacySteps.customCallbox = <tên>
//   nhà cung cấp thế hệ 1: vietguy/fpt/nexmo → sender (+ account dự phòng nếu credential khác); hubspot → bỏ
//   (hapikey ngừng 2022-11-30); mio → connector (signature sha256, host chờ MIO_DOMAIN); sapo/nhanh → p3_exclude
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
const ORG_FIELDS = /^(domain|portalId|tenant|tenant_id|storeId|crmUrl|url)$/;
const SENDER = /^(from|brand|Brandname|BrandName|sender)$/;
const INVIS = /[​-‍﻿]/g;
const PROVIDERS = ["vietguy", "fpt", "nexmo", "hubspot", "mio", "sapo", "nhanh"];
const PROV_BRAND: Record<string, string> = { vietguy: "vietguys", fpt: "fpt", nexmo: "nexmo" };
const SMS_BRANDS = new Set(["vietguys", "fpt", "nexmo", "infobip", "gapone", "esms"]);
const ALIAS: Record<string, string> = {
  account: "u",
  password: "pwd",
  apikey: "api_key",
  apisecret: "api_secret",
};

const normUrl = (u: string) =>
  u.replace(INVIS, "").trim().replace(/\{\{\s*([\w.-]+)\s*\}\}/g, "{$1}").replace(
    /\{\s*([\w.-]+)\s*\}/g,
    "{$1}",
  );
/** url → [host, path]; host = scheme://host[:port] hoặc {biến}…; path giữ query */
function splitHost(url: string): [string, string] {
  const u = normUrl(url);
  const m = u.match(/^(https?:\/\/[^/?#]+|\{[\w.-]+\}[^/?#]*)(.*)$/i);
  return m ? [m[1].toLowerCase(), m[2] || "/"] : ["", u || "/"];
}
function brandOfHost(host: string, fallback: string) {
  const bare = host.replace(/^https?:\/\//, "").replace(/:\d+$/, "");
  const labels = bare.slice(bare.lastIndexOf("}") + 1).replace(/^[.-]/, "").split(".").filter(Boolean);
  if (labels.length < 2) return fallback;
  const sld = ["com", "net", "org", "edu", "gov"].includes(labels[labels.length - 2]) && labels.length >= 3
    ? labels[labels.length - 3]
    : labels[labels.length - 2];
  return ({ hubapi: "hubspot", zohoapis: "zoho", force: "salesforce" } as Record<string, string>)[sld] ?? sld;
}
const pageHost = (v: unknown) =>
  typeof v === "string" && v.trim()
    ? v.replace(INVIS, "").trim().replace(/^https?:\/\//i, "").replace(/[/?#].*$/, "").toLowerCase()
    : null;
const sha = async (x: unknown) => {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const isAuthEp = (e: Doc) => String(e.type ?? "").toLowerCase() === "auth";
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
/** đoán kiểu hồ sơ để dựng tay sau (chỉ gợi ý) */
function suggestAuth(params: string[], tokenReq: Doc | undefined) {
  if (tokenReq) return /oauth|token/i.test(String(tokenReq.url)) ? "oauth2|tokenEndpoint" : "tokenEndpoint";
  if (params.some((p) => /^authorization$/i.test(p))) return "basic|bearer";
  if (params.some((p) => /key|token|secret/i.test(p))) return "apiKey";
  return params.length ? "apiKey" : "none";
}

interface Acc {
  id: string;
  label: string | null;
  config: Record<string, unknown>;
  credentials: Record<string, unknown>;
  plain: Record<string, unknown>; // credential gốc – chỉ trong RAM để tính fingerprint / so khớp
  senders: Set<string>;
  users: string[];
}
interface Conn {
  key: string;
  tenant: string;
  label: string;
  host: string;
  resolved: string;
  spec: {
    from: string | null;
    name: string;
    engine: string | null;
    provides: string[];
    channels: Record<string, unknown>;
  };
  authProfiles: Record<string, unknown>[];
  endpoints: Record<string, unknown>[];
  links: Record<string, unknown>[];
  config: Record<string, unknown>;
  accounts: Acc[];
  settings: Record<string, unknown>;
  pending: string | null;
  mergedFrom: string[];
  exact: string;
  orgKey: string;
  owners: Set<string>; // id integrator cũ dùng connector này
  createdAt?: number;
  legacy?: ReturnType<typeof legacyRef>;
}
interface Tab {
  label: string | null;
  uses: string[];
  script: null;
  layout: unknown;
  legacySteps: unknown;
}
interface PendingHook {
  t: string;
  owner: string;
  on: string;
  delayMs?: number;
  steps: Record<string, unknown>[];
}
let secrets: Secrets | undefined;
let members = new Map<string, string[]>();
let tplById = new Map<string, Doc>();
let epsAll: Doc[] = [];
let conns: Conn[] = [];
let ownerConns = new Map<string, string[]>(); // id integrator cũ → key connector
let tabs = new Map<string, Map<string, Tab>>();
let pendingTabs: { t: string; owner: string; label: string; oldName: string; d: Doc }[] = [];
let pendingHooks: PendingHook[] = [];
let provs: { coll: string; d: Doc }[] = [];
// webScan (§10.12b): whitelist website + luật tìm số – thay GcallsIntegration.json + renderTooltip.js
let pendingWeb: {
  t: string;
  owner: string;
  oldName: string;
  wl: string | null;
  rt: Record<string, unknown>[];
  userInfo: unknown;
  keys: string[];
}[] = [];
let gcallsIntegration: { name: string[]; listDomain: string[] }[] = [];
// SIP (§10.12a/b, P1 bảo lưu → làm 2026-12-11): user-service.sipAccount_<t> → connector SIP (1 host = websocket),
// account = 1 máy nhánh, users từ agent.idSip cũ (agent 1.0.0 không còn idSip)
let sipDocs: { t: string; d: Doc }[] = [];
let sipUsers = new Map<string, string[]>(); // "<t>|<idSip>" → idUser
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

/** thêm connector (hoặc gộp vào bản trùng hệt / thêm account cùng org); trả key */
async function upsertConn(
  c: Omit<Conn, "exact" | "orgKey" | "owners">,
  identity: unknown,
  owner: string,
  wlNote: string,
) {
  const exact = await sha({
    h: c.resolved,
    f: c.endpoints.map((e) => [e.method, e.path, e.parameters ?? null]),
    l: c.links,
    p: c.accounts[0]?.plain ?? {},
  });
  const same = conns.find((x) => x.tenant === c.tenant && x.exact === exact);
  if (same) {
    same.mergedFrom.push(...c.mergedFrom);
    same.owners.add(owner);
    for (const v of c.accounts[0]?.senders ?? []) same.accounts[0]?.senders.add(v);
    inc(`gộp trùng hệt · ${c.tenant} · ${same.label} ← ${c.label} · ${wlNote}`);
    inc("connector: gộp bản trùng hệt");
    return same.key;
  }
  const orgKey = `${c.tenant}|${c.resolved}|${JSON.stringify(identity)}`;
  const hasIdentity = Array.isArray(identity) && identity.length > 0 || c.host.includes("{");
  const org = hasIdentity ? conns.find((x) => x.orgKey === orgKey) : undefined;
  if (org && c.accounts[0]) {
    org.accounts.push({ ...c.accounts[0], id: owner, label: c.label, users: [] });
    org.mergedFrom.push(...c.mergedFrom);
    org.owners.add(owner);
    inc(`account cùng org · ${c.tenant} · ${org.label} ← ${c.label}`);
    inc("connector: thêm account cùng org");
    return org.key;
  }
  conns.push({
    ...c,
    exact,
    orgKey: hasIdentity ? orgKey : `${c.tenant}|${c.key}`,
    owners: new Set([owner]),
  });
  return c.key;
}

registerMapper({
  source: "third-party-service.integrator",
  collections: () => Promise.resolve(["integrator", ...PROVIDERS]),
  async prepare(db) {
    secrets = new Secrets(Deno.env.get("ENCRYPTION_KEY") ?? "");
    conns = [];
    ownerConns = new Map();
    tabs = new Map();
    pendingTabs = [];
    pendingHooks = [];
    provs = [];
    pendingWeb = [];
    rep = {};
    // đọc whitelist cũ lúc chạy (không chép domain của khách vào repo public); lỗi mạng → bỏ qua, báo cáo
    try {
      const raw = Deno.env.get("P3_GCALLS_INTEGRATION_JSON") ??
        await (await fetch("https://static.gcalls.co/Json/GcallsIntegration.json", {
          signal: AbortSignal.timeout(15000),
        })).text();
      gcallsIntegration = JSON.parse(raw);
    } catch {
      gcallsIntegration = [];
      inc("webScan: không đọc được GcallsIntegration.json");
    }
    const us = db("user-service"), tp = db("third-party-service");
    const validUsers = new Set((await db("access-service").coll("user").find({})).map((u) => String(u._id)));
    members = new Map();
    sipDocs = [];
    sipUsers = new Map();
    for (const coll of await us.listCollections()) {
      if (!coll.startsWith("agent_") || coll.length <= 6) continue;
      const t = coll.slice(6);
      const live = (await us.coll(coll).find({})).filter((a) => alive(a) && validUsers.has(String(a._id)));
      members.set(t, live.map((a) => String(a._id)).sort());
      for (const a of live) {
        if (!a.idSip) continue;
        const k = `${t}|${a.idSip}`;
        sipUsers.set(k, [...(sipUsers.get(k) ?? []), String(a._id)].sort());
      }
    }
    for (const coll of await us.listCollections()) {
      if (!coll.startsWith("sipAccount_") || coll.length <= 11) continue;
      const t = coll.slice(11);
      for (const d of await us.coll(coll).find({})) {
        if (!alive(d)) inc("sip: đã xoá → bỏ");
        else if (!members.has(t)) inc("sip: tenant không có agent → bỏ");
        else sipDocs.push({ t, d });
      }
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
      provs.push({ coll, d });
      return [];
    }
    const id = String(d._id);
    if (P3_EXCLUDED_INTEGRATORS[id]) return inc("integrator: loại theo p3_exclude (host không còn)"), [];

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
    const label = redact(s(d.description)) ?? oldName;
    const wl = pageHost(d.host);
    const info = d.info && typeof d.info === "object" ? d.info as Record<string, unknown> : {};
    const identity = Object.entries(pub).filter(([k]) => ORG_FIELDS.test(k)).sort();
    const c0 = ms(d.createdAt);
    const keys: string[] = [];

    // ---- hồ sơ xác thực `legacy` (tái hiện engine cũ) – endpoint auth có thể ở host khác
    const authEps = mine.filter(isAuthEp);
    const dataEps = mine.filter((e) => !isAuthEp(e));
    const paramNames = Object.keys((tpl?.parameters ?? {}) as object);
    const needAuth = paramNames.length > 0 || authEps.length > 0 || Object.keys(plain).length > 0;
    const legacyProfile = needAuth
      ? {
        id: "legacy",
        type: "legacy",
        parameters: tpl?.parameters ?? Object.fromEntries(Object.keys(fields).map((k) => [k, null])),
        tokenRequest: authEps[0]
          ? {
            name: String(authEps[0].name),
            method: s(authEps[0].method),
            url: normUrl(String(authEps[0].url ?? "")),
            parameters: authEps[0].parameters ?? null,
            hardParams: authEps[0].hardParams ?? null,
            response: authEps[0].response ?? null,
          }
          : null,
        refresh: { mode: "lazy" },
        suggest: suggestAuth(paramNames, authEps[0]),
      }
      : null;
    const profiles = [{ id: "none", type: "none" }, ...(legacyProfile ? [legacyProfile] : [])];
    const acc0 = async (ctx: string): Promise<Acc> => ({
      id: "default",
      label: null,
      config: {},
      credentials: legacyProfile ? { legacy: await encAll(plain, ctx) } : {},
      plain,
      senders: new Set(senders),
      users: ["*"],
    });

    // ---- endpoint dữ liệu → nhóm theo host
    const byHost = new Map<string, Doc[]>();
    for (const e of dataEps) {
      const [h] = splitHost(String(e.url ?? ""));
      byHost.set(h, [...(byHost.get(h) ?? []), e]);
    }
    const hosts = [...byHost.keys()].sort();
    let brand = hosts.find(Boolean) ? brandOfHost(hosts.find(Boolean)!, oldName) : oldName;
    brand = RENAME[brand] ?? brand;
    const from = brand === "gcalls" ? "gcallsce@1.0.0" : CUSTOM.has(brand) ? null : `${brand}@1.0.0`;
    const {
      dataFunction: _a,
      logFunction: _b,
      preLogFunction: _c,
      smsFunction: _d,
      handleCreate: _e,
      handleTicket: _f,
      renderTooltip: _g,
      userInfo: _h,
      ...restInfo
    } = info;
    const settings = {
      ...restInfo,
      ...(typeof d.info === "string" || typeof d.info === "boolean" ? { info: d.info } : {}),
      ...(d.replace_field_names !== undefined ? { replace_field_names: d.replace_field_names } : {}),
    };
    for (const h of hosts) {
      const list = byHost.get(h)!;
      const endpoints = list.map((e): Record<string, unknown> => {
        const { url: _u, ...rest } = endpointOf(e);
        return {
          ...rest,
          path: splitHost(String(e.url ?? ""))[1],
          auth: legacyProfile ? "legacy" : "none",
          ...endpointStatus(brand, String(e.url ?? "")),
        };
      }).sort((a, b) => `${a.name}|${a.legacyId}`.localeCompare(`${b.name}|${b.legacyId}`));
      const seen = new Map<string, number>();
      for (const e of endpoints) {
        const n = seen.get(String(e.name)) ?? 0;
        seen.set(String(e.name), n + 1);
        if (n) (e.name = `${e.name}~${n + 1}`), inc("endpoint trùng tên trong connector (đặt ~k)");
      }
      const isSms = SMS_BRANDS.has(brand) &&
        endpoints.some((e) => e.legacyType === "send_sms" || /send/i.test(String(e.name)));
      const key = hosts.length === 1 ? id : `${id}@${(await sha(h)).slice(0, 6)}`;
      const resolved = h.replace(/\{([\w.-]+)\}/g, (m, k) => (pub[k] ? String(pub[k]) : m));
      keys.push(
        await upsertConn(
          {
            key,
            tenant: t,
            label: hosts.length === 1 ? label : `${label} · ${h.replace(/^https?:\/\//, "")}`,
            host: h || "(không host)",
            resolved,
            spec: {
              from,
              name: from ? brand : oldName,
              engine: h ? null : "m-integrate-service (url tương đối)",
              provides: isSms ? ["sms"] : [],
              channels: {},
            },
            authProfiles: profiles,
            endpoints,
            links: [],
            config: pub,
            accounts: [await acc0(`${t}|${key}`)],
            settings,
            pending: brand === "gcalls" ? "gcallsce" : null,
            mergedFrom: [id],
            createdAt: c0,
            legacy: legacyRef(d, "third-party-service", "integrator"),
          },
          identity,
          id,
          wl ?? "-",
        ),
      );
      inc(from ? "connector theo brand (from)" : "connector custom");
    }

    // ---- link mở tab (quickOpenUrl cũ) → connector theo host của url (không endpoint)
    const quick: { on: string; step: Record<string, unknown> }[] = [];
    for (
      const [on, fn] of [["callStarted", "preLogFunction"], ["callEnded", "logFunction"], [
        "smsSent",
        "smsFunction",
      ]]
    ) {
      for (const st of (Array.isArray(info[fn]) ? info[fn] : []) as Record<string, unknown>[]) {
        const q = st?.quickOpenUrl as Record<string, unknown> | undefined;
        if (q && typeof q.Url === "string" && (!st.templateName || !st.endpointName)) {
          quick.push({ on, step: st });
        }
      }
    }
    for (const { step } of quick) {
      const q = step.quickOpenUrl as Record<string, unknown>;
      const [h, path] = splitHost(String(q.Url));
      const key = `${id}@link-${(await sha(h)).slice(0, 6)}`;
      const k = await upsertConn(
        {
          key,
          tenant: t,
          label: `${label} · mở trang`,
          host: h,
          resolved: h,
          spec: { from: null, name: brandOfHost(h, oldName), engine: null, provides: [], channels: {} },
          authProfiles: [{ id: "none", type: "none" }],
          endpoints: [],
          links: [{ name: "quickOpen", path, vars: q.replaceData ?? null }],
          config: {},
          accounts: [],
          settings: {},
          pending: null,
          mergedFrom: [id],
          createdAt: c0,
          legacy: legacyRef(d, "third-party-service", "integrator"),
        },
        [],
        id,
        wl ?? "-",
      );
      if (!keys.includes(k)) keys.push(k);
      inc("connector chỉ link (newTab)");
    }
    ownerConns.set(id, [...new Set([...(ownerConns.get(id) ?? []), ...keys])]);
    if (!keys.length) {
      inc(`không connector (UI / custom callbox) · ${t} · ${label} · template cũ: ${oldName}`);
    }

    // ---- iframe, hooks, webScan: xử lý ở finalize (cần đủ connector để gắn key)
    pendingTabs.push({ t, owner: id, label, oldName, d });
    for (
      const [on, fn] of [["callStarted", "preLogFunction"], ["callEnded", "logFunction"], [
        "smsSent",
        "smsFunction",
      ]]
    ) {
      const steps = Array.isArray(info[fn]) ? info[fn] as Record<string, unknown>[] : [];
      if (steps.length) {
        pendingHooks.push({ t, owner: id, on, delayMs: on === "callStarted" ? 2000 : undefined, steps });
      }
    }
    const rt = Array.isArray(info.renderTooltip) ? info.renderTooltip as Record<string, unknown>[] : [];
    if (wl || rt.length || info.userInfo) {
      pendingWeb.push({ t, owner: id, oldName, wl, rt, userInfo: info.userInfo ?? null, keys });
    }
    return [];
  },
  async finalize(): Promise<Mapped[]> {
    // ---- nhà cung cấp thế hệ 1
    for (const { coll, d } of provs) {
      const t = String(d.idCallcenter);
      if (coll === "hubspot") {
        inc("hubspot thế hệ 1: bỏ (hapikey ngừng 2022-11-30)");
        inc(`hapikey bỏ · ${t} · doc ${String(d._id).slice(-4)}`);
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
          host: "https://{domain}",
          resolved: "https://{domain}",
          spec: { from: null, name: "mio", engine: null, provides: [], channels: {} },
          authProfiles: [
            { id: "none", type: "none" },
            {
              id: "sign",
              type: "signature",
              alg: "sha256",
              input: "{{client_id}}{{phone}}{{secure_secret}}",
              target: { in: "body", name: "hash" },
            },
          ],
          endpoints: [{
            name: "get_investor_by_phone",
            op: "read",
            method: "POST",
            path: "/api-get-investor-by-phone",
            auth: "sign",
            transport: "relay",
            parameters: { client_id: "body", cell_phone: "body" },
            status: "active",
            replacement: null,
          }],
          links: [],
          config: Object.fromEntries(Object.entries(fields).filter(([k]) => !isSecret(k))),
          accounts: [{
            id: "default",
            label: null,
            config: {},
            credentials: { sign: await encAll(plain, `${t}|${key}`) },
            plain,
            senders: new Set(),
            users: ["*"],
          }],
          settings: {},
          pending: "mio: cần MIO_DOMAIN (env của m-integrate-service cũ)",
          mergedFrom: [`mio:${d._id}`],
          exact: key,
          orgKey: key,
          owners: new Set(),
          createdAt: ms(d.createdAt),
          legacy: legacyRef(d, "third-party-service", "mio"),
        });
        inc("mio: connector mới (signature sha256, host chờ MIO_DOMAIN)");
        continue;
      }
      const target = conns.find((c) =>
        c.tenant === t && c.spec.from === `${PROV_BRAND[coll]}@1.0.0` && c.spec.provides.includes("sms")
      ) ??
        conns.find((c) =>
          c.tenant === t && c.spec.from === `${PROV_BRAND[coll]}@1.0.0`
        );
      if (!target) {
        inc(`${coll}: không có connector cùng bên → bỏ`);
        continue;
      }
      const sender = s(d.brand) ?? s(d.from);
      const plain1: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(fields)) {
        if (isSecret(k) && !SENDER.test(k) && v !== "" && v != null) plain1[ALIAS[k] ?? k] = v;
      }
      const base = target.accounts[0]?.plain ?? {};
      const sameCred = Object.entries(plain1).every(([k, v]) =>
        base[k] === undefined || String(base[k]) === String(v)
      );
      if (sameCred) {
        if (sender) target.accounts[0]?.senders.add(sender);
        inc(`${coll}: gộp vào connector (thêm sender)`);
      } else {
        target.accounts.push({
          id: `gen1-${d._id}`,
          label: "thế hệ 1 (dự phòng)",
          config: {},
          credentials: { legacy: await encAll(plain1, `${t}|${target.key}|gen1`) },
          plain: plain1,
          senders: new Set(sender ? [sender] : []),
          users: [],
        });
        inc(`${coll}: credential khác → account dự phòng (users rỗng)`);
      }
      target.mergedFrom.push(`${coll}:${d._id}`);
    }

    // ---- iframe.tabs: theo integrator cũ có dataFunction / iframe / handle* / custom callbox
    const findEp = (t: string, owner: string, name: unknown) => {
      const own = ownerConns.get(owner) ?? [];
      const pool = [
        ...conns.filter((c) => own.includes(c.key)),
        ...conns.filter((c) => c.tenant === t && !own.includes(c.key)),
      ];
      for (const c of pool) {
        const e = c.endpoints.find((x) => x.name === name || x.legacyId === name);
        if (e) return { connector: c.key, endpoint: String(e.name) };
      }
      return null;
    };
    for (const p of pendingTabs) {
      const info = p.d.info && typeof p.d.info === "object" ? p.d.info as Record<string, unknown> : {};
      const own = ownerConns.get(p.owner) ?? [];
      const legacySteps = {
        ...(Array.isArray(info.dataFunction) ? { dataFunction: info.dataFunction } : {}),
        ...(Array.isArray(info.handleCreate) ? { handleCreate: info.handleCreate } : {}),
        ...(Array.isArray(info.handleTicket) ? { handleTicket: info.handleTicket } : {}),
      };
      if (!p.d.iframe && !Object.keys(legacySteps).length) continue;
      const uses = new Set(own);
      for (const st of (legacySteps.dataFunction ?? []) as Record<string, unknown>[]) {
        const f = findEp(p.t, p.owner, st?.endpointName);
        if (f) uses.add(f.connector);
      }
      const tab: Tab = {
        label: p.label,
        uses: [...uses].sort(),
        script: null,
        layout: p.d.iframe ?? null,
        legacySteps,
      };
      if (!tabs.has(p.t)) tabs.set(p.t, new Map());
      tabs.get(p.t)!.set(await sha({ ...tab, label: null }), tab);
      inc("iframe.tab");
    }
    // ---- hooks: trigger + actions (callApi với endpoint tìm được, newTab với quickOpenUrl)
    const hooks = new Map<string, Map<string, Record<string, unknown>>>();
    for (const h of pendingHooks) {
      const actions: Record<string, unknown>[] = [];
      for (const st of h.steps) {
        const q = st?.quickOpenUrl as Record<string, unknown> | undefined;
        if (q && (!st.templateName || !st.endpointName)) {
          const c = conns.find((x) =>
            x.tenant === h.t && x.links.length && (ownerConns.get(h.owner) ?? []).includes(x.key)
          );
          actions.push(
            c
              ? { type: "newTab", connector: c.key, link: "quickOpen" }
              : { type: "newTab", legacySteps: [st] },
          );
          continue;
        }
        const f = findEp(h.t, h.owner, st?.endpointName);
        actions.push(
          f
            ? { type: "callApi", connector: f.connector, endpoint: f.endpoint, legacySteps: [st] }
            : { type: "callApi", legacySteps: [st] },
        );
        if (!f) inc("hook: bước không tìm được endpoint (giữ legacySteps)");
      }
      const hook = { trigger: { on: h.on, ...(h.delayMs ? { delayMs: h.delayMs } : {}) }, actions };
      if (!hooks.has(h.t)) hooks.set(h.t, new Map());
      hooks.get(h.t)!.set(await sha(hook), hook);
      inc(`hook ${h.on}`);
    }

    // ---- SIP (chốt 2026-12-11): 1 SIP domain = 1 connector (1 tenant có thể dùng nhiều domain);
    // host = websocket (domain có >1 websocket → lấy websocket nhiều account nhất, báo ⚠); account = máy nhánh
    // chốt 2026-12-11 (2): cùng 1 domain có thể tồn tại trên 2 PBX khác nhau (gc03-pbx / gc04-pbx) và đăng ký song song
    // → bản chất khác nhau: 1 connector = 1 (PBX websocket, SIP domain). SBC là hạ tầng cũ, không dùng nữa → bỏ.
    const sipKeys = new Set<string>();
    const sipGroups = new Map<string, { t: string; ws: string; domain: string; docs: Doc[] }>();
    for (const { t, d } of sipDocs) {
      const ws = String(d.websocket ?? "").trim().toLowerCase().replace(/^wss?:\/\//, "").replace(
        /\/.*$/,
        "",
      );
      const domain = String(d.domain ?? "").trim().toLowerCase();
      if (/(^|[.-])sbc\d*([.-]|$)/.test(ws)) {
        inc("sip: websocket SBC (cũ, không dùng) → bỏ");
        continue;
      }
      if (!ws) inc("sip: ⚠ account thiếu websocket");
      if (!domain) inc("sip: ⚠ account thiếu domain");
      const g = `${t}|${ws}|${domain}`;
      if (!sipGroups.has(g)) sipGroups.set(g, { t, ws, domain, docs: [] });
      sipGroups.get(g)!.docs.push(d);
    }
    const domainsMultiPbx = new Map<string, Set<string>>();
    for (const g of sipGroups.values()) {
      const k = `${g.t}|${g.domain}`;
      domainsMultiPbx.set(k, (domainsMultiPbx.get(k) ?? new Set()).add(g.ws));
    }
    inc(
      "sip: domain trên >1 PBX (tách connector)",
      [...domainsMultiPbx.values()].filter((x) => x.size > 1).length,
    );
    const assigned = new Set<string>();
    for (
      const g of [...sipGroups.values()].sort((a, b) =>
        `${a.t}${a.ws}${a.domain}`.localeCompare(`${b.t}${b.ws}${b.domain}`)
      )
    ) {
      const key = `sip@${(await sha(`${g.ws}|${g.domain}`)).slice(0, 6)}`;
      const accounts: Acc[] = [];
      for (
        const d of g.docs.sort((a, b) =>
          String(a.extension).localeCompare(String(b.extension), "en", { numeric: true })
        )
      ) {
        const ext = String(d.extension ?? "").trim();
        const idk = `sip:${ext}@${g.domain}@${g.ws}`;
        if (sipKeys.has(`${g.t}|${idk}`)) {
          inc("sip: ⚠ trùng máy nhánh@domain trên cùng PBX → bỏ bản sau");
          continue;
        }
        sipKeys.add(`${g.t}|${idk}`);
        const users = sipUsers.get(`${g.t}|${d._id}`) ?? [];
        users.forEach((u) => assigned.add(`${g.t}|${u}`));
        if (!users.length) inc("sip: account chưa gán agent");
        if (users.length > 1) inc("sip: account dùng chung >1 agent → shareable = true");
        if (!d.password) inc("sip: ⚠ thiếu mật khẩu");
        const plain = { extension: ext, password: String(d.password ?? "") };
        accounts.push({
          id: String(d._id),
          label: ext,
          config: { extension: ext, proxy: d.proxy ? String(d.proxy) : null },
          credentials: { sip: await encAll({ password: plain.password }, `${g.t}|${key}|${d._id}`) },
          plain,
          senders: new Set(),
          users,
        });
      }
      conns.push({
        key,
        tenant: g.t,
        label: "SIP",
        host: `wss://${g.ws}`,
        resolved: `wss://${g.ws}`,
        spec: { from: null, name: "sip", engine: "jssip", provides: ["call"], channels: { call: true } },
        authProfiles: [{
          id: "sip",
          type: "sip",
          // trường nhập của mỗi account: máy nhánh bắt buộc có (cho phép rỗng), mật khẩu bí mật giao xuống trình duyệt
          fields: [
            { name: "extension", in: "config", required: true, allowEmpty: true, secret: false },
            { name: "password", in: "secrets", required: false, secret: true, exposure: "client" },
          ],
        }],
        endpoints: [],
        links: [],
        config: { domain: g.domain },
        accounts,
        settings: {},
        pending: null,
        mergedFrom: g.docs.map((d) => `user-service.sipAccount_${g.t}:${d._id}`).sort(),
        exact: key,
        orgKey: `${g.t}|${key}`,
        owners: new Set(),
        createdAt: (() => {
          const v = Math.min(...g.docs.map((d) => Number(d.createdAt) || Infinity));
          return Number.isFinite(v) ? v : undefined;
        })(),
        legacy: legacyRef(g.docs[0], "user-service", `sipAccount_${g.t}`),
      });
      inc("sip: connector", 1);
      inc("sip: account", accounts.length);
    }
    for (const [k, us2] of sipUsers) {
      const [t, idSip] = k.split("|");
      if (!sipDocs.some((x) => x.t === t && String(x.d._id) === idSip)) {
        inc("sip: ⚠ agent.idSip trỏ tới account không còn", us2.length);
      }
    }
    for (const [t, m] of members) {
      if (sipDocs.some((x) => x.t === t)) {
        inc(
          "sip: agent chưa có máy nhánh",
          m.filter((u) => !assigned.has(`${t}|${u}`)).length,
        );
      }
    }
    for (const t of new Set(sipDocs.map((x) => x.t))) {
      inc(`sip · ${t} · ${conns.filter((c) => c.tenant === t && c.spec.name === "sip").length} connector`);
    }

    // ---- webScan: host trang cũ + domain của GcallsIntegration.json gán chắc chắn
    const tenantsByName = new Map<string, Set<string>>();
    for (const w of pendingWeb) {
      tenantsByName.set(w.oldName, (tenantsByName.get(w.oldName) ?? new Set()).add(w.t));
    }
    const webScans = new Map<string, Map<string, Record<string, unknown>>>();
    for (const w of pendingWeb) {
      const apiHosts = new Set(
        conns.filter((c) => w.keys.includes(c.key)).map((c) =>
          c.resolved.replace(/^https?:\/\//, "").replace(/:\d+$/, "")
        ),
      );
      const fromJson = new Set<string>();
      for (const g of gcallsIntegration) {
        const own = (g.name ?? []).includes(w.oldName);
        for (const dom of g.listDomain ?? []) {
          const dmn = String(dom).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "");
          // integrator chỉ-whitelist mang tên riêng của 1 khách → lấy hết; còn lại → chỉ domain trùng host trang / host API
          if (
            (own && !w.keys.length && tenantsByName.get(w.oldName)!.size === 1) || dmn === w.wl ||
            apiHosts.has(dmn)
          ) {
            fromJson.add(dmn);
          }
        }
      }
      const hosts = [...new Set([...(w.wl ? [w.wl] : []), ...fromJson])].sort();
      const ws = {
        id: w.owner,
        hosts,
        paths: [...new Set(w.rt.map((r) => String(r.path ?? "")).filter(Boolean))],
        selectors: [
          ...new Set(
            w.rt.flatMap((r) => String(r.element ?? "").split(";").map((x) => x.trim()).filter(Boolean)),
          ),
        ],
        markClass: "clickcall-gcalls",
        autoDetect: false,
        actions: ["call", "sms"],
        userInfo: w.userInfo,
      };
      if (!webScans.has(w.t)) webScans.set(w.t, new Map());
      const k = await sha({ p: ws.paths, s: ws.selectors, u: ws.userInfo });
      const prev = webScans.get(w.t)!.get(k);
      if (prev) prev.hosts = [...new Set([...(prev.hosts as string[]), ...hosts])].sort();
      else webScans.get(w.t)!.set(k, ws);
      inc(
        w.rt.length || w.userInfo
          ? "webScan: có luật tìm số (renderTooltip/userInfo)"
          : "webScan: chỉ whitelist website",
      );
      inc("webScan: host lấy thêm từ GcallsIntegration.json", [...fromJson].filter((d) => d !== w.wl).length);
      if (!hosts.length) inc("webScan: ⚠ không có host nào");
    }
    for (const [t, m] of webScans) {
      inc(
        `webScan · ${t} · ${m.size} mục · ${
          new Set([...m.values()].flatMap((x) => x.hosts as string[])).size
        } host`,
      );
    }

    const out: Mapped[] = [];
    for (const c of conns.sort((a, b) => `${a.tenant}|${a.key}`.localeCompare(`${b.tenant}|${b.key}`))) {
      const fingerprint = await connectorFingerprint(
        {
          hosts: [c.resolved],
          endpoints: [
            ...c.endpoints.map((e) => ({ ...e, url: `${c.resolved}${e.path}` })),
            ...c.links.map((l) => ({ name: l.name, url: `${c.resolved}${l.path}` })),
          ],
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
          host: c.host,
          spec: c.spec,
          authProfiles: c.authProfiles,
          endpoints: c.endpoints,
          links: c.links,
          config: c.config,
          credentialPolicy: "assign",
          // chốt 2026-12-11: "account" dành cho danh tính (personal/business) → thực thể xác thực = credentials
          credentials: c.accounts.map((a) => ({
            id: a.id,
            label: a.label,
            config: a.config,
            secrets: a.credentials,
            senders: [...a.senders].sort(),
            users: a.users,
            // gán >1 user chỉ khi bật; dữ liệu cũ đang dùng chung thì giữ bật để không đổi hành vi
            shareable: a.users.length > 1,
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
      const tb = [...(tabs.get(t)?.values() ?? [])];
      if (!keys.length && !tb.length) {
        inc("tenant không có tích hợp");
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
          description: "gộp từ third-party-service khi chuyển dữ liệu (§10.12b)",
          isActive: true,
          isDefault: true,
          members: m,
          connectors: keys,
          iframe: { tabs: tb },
          hooks: [...(hooks.get(t)?.values() ?? [])],
          webScan: [...(webScans.get(t)?.values() ?? [])],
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
