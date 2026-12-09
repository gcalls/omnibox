// So I/O mobile.gcalls.co ↔ integrate.gcalls.co (§10.5). Đăng nhập callbox.gcalls.co → DevTools Console → dán file này.
//   await cmp('/agents/all', 'agentList', {}, { ignore: ['_m', '_h'], sortBy: '_id' })
// apiKey hỏi một lần, giữ trong sessionStorage, không in ra. Kết quả: ✔ PASSED hoặc danh sách khác biệt.
(() => {
  const INTEGRATE = globalThis.INTEGRATE_URL || "https://integrate.gcalls.co";
  const MOBILE = globalThis.MOBILE_URL || "https://mobile.gcalls.co";

  const ask = (k, msg) => {
    let v = sessionStorage.getItem(k);
    if (!v) {
      v = prompt(msg) || "";
      sessionStorage.setItem(k, v);
    }
    return v;
  };

  const strip = (v, ignore) => {
    if (Array.isArray(v)) return v.map((x) => strip(x, ignore));
    if (v && typeof v === "object") {
      const o = {};
      for (const k of Object.keys(v).sort()) if (!ignore.includes(k)) o[k] = strip(v[k], ignore);
      return o;
    }
    return v;
  };

  const diff = (a, b, path = "$", out = []) => {
    if (out.length >= 50) return out;
    if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b)) {
      out.push(`${path}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
    } else if (a && typeof a === "object") {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], `${path}.${k}`, out);
    } else if (a !== b) out.push(`${path}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
    return out;
  };

  globalThis.cmp = async (oldPath, fn, params = {}, opts = {}) => {
    const ignore = opts.ignore ?? ["_m", "_h"];
    const tenant = ask("cmp.tenant", "idTenant:");
    const user = ask("cmp.user", "idUser:");
    const key = ask("cmp.key", "apiKey (không in ra):");
    const qs = new URLSearchParams(params).toString();
    const [oldRes, newRes] = await Promise.all([
      fetch(`${MOBILE}${oldPath}${qs ? "?" + qs : ""}`, { credentials: "include" }).then((r) => r.json()),
      fetch(`${INTEGRATE}/${tenant}/${user}/-/mongodb/${fn}${qs ? "?" + qs : ""}`, {
        headers: { "X-Api-Key": key },
      }).then((r) => r.json()),
    ]);
    let a = opts.pick ? opts.pick(oldRes) : oldRes;
    let b = newRes.success ? newRes.result : newRes;
    if (opts.sortBy && Array.isArray(a) && Array.isArray(b)) {
      const by = (x, y) => String(x[opts.sortBy]).localeCompare(String(y[opts.sortBy]));
      a = [...a].sort(by);
      b = [...b].sort(by);
    }
    const d = diff(strip(a, ignore), strip(b, ignore));
    if (!d.length) console.log(`✔ PASSED ${oldPath} ↔ ${fn}`);
    else {console.warn(
        `✘ ${d.length}${d.length >= 50 ? "+" : ""} khác biệt ${oldPath} ↔ ${fn}\n` + d.join("\n"),
      );}
    return d;
  };
  console.log("cmp(oldPath, fn, params, { ignore, sortBy, pick }) sẵn sàng");
})();
