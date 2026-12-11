// P3 (f) – các bước trong info.* (dataFunction, logFunction, preLogFunction, smsFunction, handleCreate, handleTicket)
// của integrator cũ: mỗi bước trỏ templateName + endpointName nào, có khai báo trong collection `endpoint` không,
// hay có url gọi thẳng. Chỉ in tên, khoá, host mẫu – không in giá trị.
//   deno run -A --env-file=.env scripts/p3-steps.ts [--template vnresource]
import { MongoClient } from "mongodb";
import { parseArgs } from "node:util";
import { type D, splitUrl } from "./p3_lib.ts";

const { values: a } = parseArgs({ args: Deno.args, options: { template: { type: "string" } } });
const client = new MongoClient(Deno.env.get("MONGO_SRV")!, { appName: "integrate-p3-steps" });
const FNS = ["dataFunction", "logFunction", "preLogFunction", "smsFunction", "handleCreate", "handleTicket"];

/** tìm mọi chuỗi trông như url trong 1 bước → host mẫu */
function urls(x: unknown, out: Set<string>) {
  if (typeof x === "string" && /^(https?:\/\/|\{\{?\s*\w+\s*\}?\}\/)/i.test(x.trim())) {
    out.add(splitUrl(x).host || x.slice(0, 30));
  } else if (Array.isArray(x)) x.forEach((y) => urls(y, out));
  else if (x && typeof x === "object") Object.values(x).forEach((y) => urls(y, out));
}

try {
  const tp = client.db("third-party-service");
  const tpls = await tp.collection("template").find({}).toArray() as D[];
  const tplName = new Map(tpls.map((t) => [String(t._id), String(t.name)]));
  const tplIdByName = new Map(tpls.map((t) => [String(t.name), String(t._id)]));
  const eps = (await tp.collection("endpoint").find({}).toArray() as D[]).filter((e) => e.deleted !== true);
  const ints = (await tp.collection("integrator").find({}).toArray() as D[]).filter((i) =>
    i.deleted !== true
  );
  const out: string[] = [];
  for (const i of ints) {
    const own = i.idTemplate ? tplName.get(String(i.idTemplate)) ?? "?" : String(i.integrator ?? "–");
    if (a.template && own !== a.template) continue;
    const info = i.info && typeof i.info === "object" ? i.info as D : {};
    const rows: string[] = [];
    for (const fn of FNS) {
      const steps = info[fn];
      if (!Array.isArray(steps)) continue;
      steps.forEach((st: D, k: number) => {
        const tn = typeof st?.templateName === "string" ? st.templateName : null;
        const en = typeof st?.endpointName === "string" ? st.endpointName : null;
        const tid = tn ? tplIdByName.get(tn) : undefined;
        const byTpl = en && tid ? eps.filter((e) => e.name === en && String(e.idTemplate ?? "") === tid) : [];
        const byName = en ? eps.filter((e) => e.name === en) : [];
        const u = new Set<string>();
        urls(st, u);
        const where = !en
          ? "không có endpointName"
          : byTpl.length
          ? `✅ khai báo trong endpoint (template ${tn}): ${
            byTpl.map((e) =>
              `${e.method} ${splitUrl(String(e.url ?? "")).host}${splitUrl(String(e.url ?? "")).path}`
            ).join(" | ")
          }`
          : byName.length
          ? `⚠ có endpoint cùng tên nhưng khác template (${
            [
              ...new Set(
                byName.map((e) => e.idTemplate ? tplName.get(String(e.idTemplate)) : `nhóm ${e.integrator}`),
              ),
            ].join(", ")
          })`
          : "❌ không có trong collection endpoint";
        rows.push(
          `| ${fn}[${k}] | ${tn ?? "–"} | ${en ?? "–"} | ${where} | ${
            u.size ? [...u].map((x) => `\`${x}\``).join(" ") : "–"
          } | ${Object.keys(st ?? {}).sort().join(", ")} |`,
        );
      });
    }
    if (!rows.length) continue;
    out.push(
      `### ${i.idCallcenter} · integrator …${String(i._id).slice(-4)} · template/nhóm cũ: ${own}`,
      "",
      "| bước | templateName | endpointName | khai báo ở đâu | url gọi thẳng trong bước | khoá của bước |",
      "|---|---|---|---|---|---|",
      ...rows,
      "",
    );
  }
  console.log(out.join("\n") || "không có bước nào");
} finally {
  await client.close();
}
