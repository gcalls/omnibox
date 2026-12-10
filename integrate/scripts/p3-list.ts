// P3 (e) – danh sách template / connector / integrator theo quy tắc chốt 2026-12-10 (note.md §10.12a):
//   connector = 1 ngữ cảnh xác thực (1 integrator cũ), bỏ 8 integrator trong p3_exclude, gộp bản trùng hệt
//   (cùng host đã thay biến + định dạng + credential), cùng org khác credential → nhiều account;
//   template theo brand (đổi tên, bỏ các bên luôn custom); collection nhà cung cấp → account / senders / connector.
// Chỉ in tên, số đếm, host mẫu, hash – không in giá trị bí mật hay host đã thay biến.
//   deno run -A --env-file=.env scripts/p3-list.ts
import { MongoClient } from "mongodb";
import { alive, brandOf, type D, formatOf, h, NON_SECRET, redact, splitUrl } from "./p3_lib.ts";
import { P3_EXCLUDED_INTEGRATORS, P3_EXCLUDED_PROVIDERS } from "../src/migrate/p3_exclude.ts";

const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-list" });
const INVIS = /[​-‍﻿]/g;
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
// tên người gửi (brandname / số gửi) không phải credential → senders[] của account
const SENDER = /^(from|brand|Brandname|BrandName|sender)$/;

try {
  const tp = client.db("third-party-service"),
    us = client.db("user-service"),
    ac = client.db("access-service");
  const validUsers = new Set(
    (await ac.collection("user").find({}, { projection: { _id: 1 } }).toArray()).map((u) => String(u._id)),
  );
  const members = new Map<string, number>();
  for (const c of (await us.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)) {
    if (!c.startsWith("agent_") || c.length <= 6) continue;
    const a = await us.collection(c).find({}, { projection: { _id: 1, deleted: 1 } }).toArray() as D[];
    members.set(c.slice(6), a.filter((x) => alive(x) && validUsers.has(String(x._id))).length);
  }
  const tpls = new Map(
    (await tp.collection("template").find({}).toArray() as D[]).map((t) => [String(t._id), t]),
  );
  const eps = (await tp.collection("endpoint").find({}).toArray() as D[]).filter(alive);
  const ints = (await tp.collection("integrator").find({}).toArray() as D[]).filter(alive);

  type Conn = {
    tenant: string;
    label: string;
    template: string; // brand | "(custom)" | "(gcallsce ⏸)" | "(chỉ UI)"
    hosts: Set<string>;
    fps: Set<string>;
    accounts: Set<string>;
    olds: string[];
    whitelist: number;
    senders: Set<string>;
    notes: string[];
    orgKey: string;
  };
  const conns: Conn[] = [];
  const tplStat = new Map<
    string,
    { formats: Set<string>; sources: Set<string>; conns: number; tenants: Set<string> }
  >();
  let excluded = 0, merged = 0, asAccount = 0, outside = 0;

  for (const i of ints) {
    const t = String(i.idCallcenter ?? "");
    if (!members.has(t)) {
      outside++;
      continue;
    }
    if (P3_EXCLUDED_INTEGRATORS[String(i._id)]) {
      excluded++;
      continue;
    }
    const fields = (i.fields ?? {}) as D;
    const pub = Object.fromEntries(Object.entries(fields).filter(([k]) => NON_SECRET.test(k)));
    const oldName = i.idTemplate
      ? String(tpls.get(String(i.idTemplate))?.name ?? "?")
      : String(i.integrator ?? i._id);
    const mine = i.idTemplate
      ? eps.filter((e) => String(e.idTemplate ?? "") === String(i.idTemplate))
      : i.integrator
      ? eps.filter((e) => !e.idTemplate && e.integrator === i.integrator)
      : [];
    const hosts = new Set<string>(), resolved = new Set<string>(), fps = new Set<string>();
    let brand = "";
    for (const e of mine) {
      const { host } = splitUrl(String(e.url ?? "").replace(INVIS, ""));
      hosts.add(host || "(không host)");
      resolved.add(host.replace(/\{([\w.-]+)\}/g, (m, k) => (pub[k] ? String(pub[k]) : m)));
      fps.add((await formatOf(e)).fp);
      brand ||= host ? brandOf(host, oldName) : oldName;
    }
    brand = RENAME[brand] ?? brand;
    const template = !mine.length
      ? "(chỉ UI)"
      : PENDING.has(brand)
      ? "(gcallsce ⏸)"
      : CUSTOM.has(brand)
      ? "(custom)"
      : brand;
    const credFields = Object.fromEntries(Object.entries(fields).filter(([k]) => !SENDER.test(k)));
    const senderVals = Object.entries(fields).filter(([k, v]) => SENDER.test(k) && v).map(([, v]) =>
      String(v)
    );
    const creds = await h({ fields: credFields, token: i.token ?? null, gt: i.get_token_fields ?? null });
    const identity = Object.entries(pub).filter(([k]) => ORG_FIELDS.test(k)).sort().map(([k, v]) =>
      `${k}=${v}`
    );
    const templatedHost = [...hosts].some((x) => x.includes("{"));
    const orgKey = identity.length || templatedHost
      ? `${t}|${template}|${[...resolved].sort().join(",")}|${identity.join(",")}`
      : `${t}|${String(i._id)}`; // không có định danh org → connector riêng
    const exact = await h({ r: [...resolved].sort(), f: [...fps].sort(), creds });
    const same = conns.find((c) => c.tenant === t && c.notes.includes(`#${exact}`));
    if (same) {
      merged++;
      for (const v of senderVals) same.senders.add(await h(v, 2));
      same.olds.push(String(i._id).slice(-4));
      if (i.host) same.whitelist++;
      continue;
    }
    const org = conns.find((c) => c.orgKey === orgKey);
    if (org) {
      asAccount++;
      org.accounts.add(creds);
      org.olds.push(String(i._id).slice(-4));
      if (i.host) org.whitelist++;
      org.notes.push(`#${exact}`);
      for (const v of senderVals) org.senders.add(await h(v, 2));
      continue;
    }
    conns.push({
      tenant: t,
      label: redact(String(i.description ?? "").trim()) || oldName,
      template,
      hosts,
      fps,
      accounts: new Set([creds]),
      olds: [String(i._id).slice(-4)],
      whitelist: i.host ? 1 : 0,
      senders: new Set(await Promise.all(senderVals.map((v) => h(v, 2)))),
      notes: [`#${exact}`],
      orgKey,
    });
    if (!template.startsWith("(")) {
      if (!tplStat.has(template)) {
        tplStat.set(template, { formats: new Set(), sources: new Set(), conns: 0, tenants: new Set() });
      }
      const s = tplStat.get(template)!;
      for (const f of fps) s.formats.add(f);
      s.sources.add(oldName);
      s.conns++;
      s.tenants.add(t);
    }
  }

  // collection nhà cung cấp (thế hệ 1) – theo kết luận p3-providers
  const PROV: Record<string, RegExp> = {
    vietguy: /^vietguys?$/,
    fpt: /^fpt$/,
    hubspot: /^hubspot$/,
    sapo: /^sapo/,
    nhanh: /^nhanh$/,
    nexmo: /^nexmo$/,
    mio: /^mio$/,
  };
  const provRows: string[] = [];
  for (const coll of Object.keys(PROV)) {
    for (const d of (await tp.collection(coll).find({}).toArray() as D[]).filter(alive)) {
      const t = String(d.idCallcenter ?? "");
      const target = conns.find((c) => c.tenant === t && PROV[coll].test(c.template.replace(/[()]/g, "")));
      let act: string;
      if (P3_EXCLUDED_PROVIDERS[`${coll}:${t}`]) act = `bỏ – ${P3_EXCLUDED_PROVIDERS[`${coll}:${t}`]}`;
      else if (coll === "hubspot") act = "bỏ hapikey (ngừng 2022-11-30); portalId → định danh org";
      else if (coll === "mio") {
        conns.push({
          tenant: t,
          label: "mio",
          template: "(custom)",
          hosts: new Set(["(engine m-integrate-service, ký sha256)"]),
          fps: new Set(),
          accounts: new Set(["mio"]),
          olds: [`mio:${String(d._id).slice(-4)}`],
          whitelist: 0,
          senders: new Set(),
          notes: [],
          orgKey: `${t}|mio`,
        });
        act = "custom connector mới";
      } else if (coll === "sapo") act = "connector riêng (store khác hẳn 3 connector sapo) – chờ chốt";
      else if (!target) {
        const dead = ints.some((x) =>
          String(x.idCallcenter) === t && P3_EXCLUDED_INTEGRATORS[String(x._id)] &&
          PROV[coll].test(String(x.integrator ?? ""))
        ) || coll === "nhanh";
        act = dead
          ? "bỏ (trùng integrator đã loại – host không còn)"
          : "không có connector cùng bên → connector mới";
      } else {
        const brand = d.brand ?? d.from;
        if (brand) target.senders.add(await h(brand, 2));
        act = `gộp vào connector ${target.label} (${target.template})${brand ? " · thêm sender" : ""}`;
      }
      provRows.push(`| ${coll} | ${String(d._id).slice(-4)} | ${t} | ${act} |`);
    }
  }

  const out: string[] = [];
  const tRows = [...tplStat].sort(([a], [b]) => a.localeCompare(b));
  out.push(`## 1. Template theo brand (${tRows.length}) – chỉ \`bitrix24@1.0.0\` đã ghi Mongo`, "");
  out.push(
    "| Template | gộp từ (tên cũ) | định dạng endpoint | connector | tenant |",
    "|---|---|---|---|---|",
  );
  for (const [n, s] of tRows) {
    out.push(
      `| \`${n}\` | ${
        [...s.sources].sort().join(", ")
      } | ${s.formats.size} | ${s.conns} | ${s.tenants.size} |`,
    );
  }
  const byT = (x: string) => conns.filter((c) => c.template === x).length;
  out.push(
    "",
    `Không template: custom ${byT("(custom)")} · chỉ UI ${byT("(chỉ UI)")} · gcallsce ⏸ ${
      byT("(gcallsce ⏸)")
    }`,
  );

  out.push("", `## 2. Connector (${conns.length})`, "");
  out.push(
    "| Tenant | Connector | Template | host mẫu | endpoint | account | integrator cũ | whitelist | sender |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (
    const c of conns.sort((a, b) =>
      `${a.tenant}|${a.template}|${a.label}`.localeCompare(`${b.tenant}|${b.template}|${b.label}`)
    )
  ) {
    out.push(
      `| ${c.tenant} | ${c.label.replace(/\|/g, "/").slice(0, 40)} | ${c.template} | ${
        [...c.hosts].map((x) => `\`${x}\``).join(" ")
      } | ${c.fps.size} | ${c.accounts.size} | ${c.olds.join(", ")} | ${c.whitelist} | ${
        c.senders.size || ""
      } |`,
    );
  }
  out.push(
    "",
    `Loại (p3_exclude): ${excluded} integrator · gộp bản trùng hệt: ${merged} · nhập thành account cùng org: ${asAccount} · ngoài 26 tenant: ${outside}`,
  );

  out.push(
    "",
    "### Collection nhà cung cấp (thế hệ 1)",
    "",
    "| Collection | doc | Tenant | Xử lý |",
    "|---|---|---|---|",
    ...provRows,
  );

  out.push("", `## 3. Integrator mặc định (${members.size})`, "");
  out.push("| Tenant | member | connector | template | custom | chỉ UI |", "|---|---|---|---|---|---|");
  for (const [t, m] of [...members].sort(([a], [b]) => a.localeCompare(b))) {
    const cs = conns.filter((c) => c.tenant === t);
    out.push(
      `| ${t} | ${m} | ${cs.length} | ${cs.filter((c) => !c.template.startsWith("(")).length} | ${
        cs.filter((c) => c.template === "(custom)").length
      } | ${cs.filter((c) => c.template === "(chỉ UI)").length} |`,
    );
  }
  console.log(out.join("\n"));
} finally {
  await client.close();
}
