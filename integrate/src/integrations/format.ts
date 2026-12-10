// Chuẩn hoá endpoint (§10.12a): endpoint = host + format (METHOD path?query, biến chuẩn hoá {x}).
// Dùng chung cho mapper, API ghi connector và script báo cáo.
export type D = Record<string, unknown>;
export const alive = (d: D) => d.deleted !== true;
export async function h(x: unknown, n = 4) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(x)));
  return [...new Uint8Array(d)].slice(0, n).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const norm = (s: string) =>
  s.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, "{$1}").replace(/\{\s*([\w.-]+)\s*\}/g, "{$1}")
    .replace(/(^|[/=&?.])[:]([A-Za-z_][\w]*)/g, "$1{$2}");

/** tách url → host mẫu + đường dẫn mẫu */
export function splitUrl(raw: string) {
  const u = norm(raw.trim());
  const m = u.match(/^(https?:\/\/[^/?#]+)(.*)$/i) ?? u.match(/^(\{[\w.-]+\}[^/?#]*)(.*)$/);
  const host = (m ? m[1] : "").toLowerCase();
  let path = m ? m[2] : u;
  path = path.replace(/\/\d+(?=\/|\?|$)/g, "/{id}").replace(/\/[0-9a-f]{16,}(?=\/|\?|$)/gi, "/{id}") || "/";
  return { host, path };
}
export function brandOf(host: string, fallback: string) {
  const bare = host.replace(/^https?:\/\//, "").replace(/:\d+$/, "");
  const fixed = bare.slice(bare.lastIndexOf("}") + 1).replace(/^[.-]/, "");
  const labels = fixed.split(".").filter(Boolean);
  if (labels.length < 2) return fallback;
  const sld = ["com", "net", "org", "edu", "gov"].includes(labels[labels.length - 2]) && labels.length >= 3
    ? labels[labels.length - 3]
    : labels[labels.length - 2];
  const map: Record<string, string> = {
    hubapi: "hubspot",
    zohoapis: "zoho",
    force: "salesforce",
    zohocloud: "zoho",
  };
  return map[sld] ?? sld;
}
export async function formatOf(e: D) {
  const { path } = splitUrl(String(e.url ?? ""));
  const params = Object.entries((e.parameters ?? {}) as D).map(([k, v]) => `${k}@${v}`).sort();
  const hp = e.hardParams && typeof e.hardParams === "object"
    ? Object.entries(e.hardParams as D).map(([k, v]) =>
      `${k}:${Object.keys((v ?? {}) as D).sort().join(",")}`
    ).sort()
    : typeof e.hardParams === "string" && e.hardParams
    ? ["<string>"]
    : [];
  const resp = e.response && typeof e.response === "object" ? Object.keys(e.response as D).sort() : [];
  const method = String(e.method ?? "GET").toUpperCase();
  return { method, path, fp: await h({ method, path, params, hp, resp }) };
}

/** endpoint mới (url có thể chứa {host}) → định dạng để so; host không tính */
export async function endpointFormat(e: D) {
  return (await formatOf(e)).fp;
}
