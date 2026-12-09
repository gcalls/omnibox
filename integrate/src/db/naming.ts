// Quy ước tên (§10.1): một database `omnibox`; idTenant ở tiền tố tên collection và ở _m.tenant.
//   <idTenant>_config        cấu hình của tổng đài (mọi thực thể, phân biệt bằng _m.kind)
//   <idTenant>_<timeNumber>  giao dịch, chỉ ghi thêm
//   global_config            template dùng chung (idTenant = "global")

export const GLOBAL = "global";
/** Mốc timeNumber: 2026-01-01T00:00:00Z (UTC – chốt 2026-12-10, §10.6 #1) */
export const EPOCH_MS = Date.UTC(2026, 0, 1);
export const PRE_EPOCH = "000000000";

/**
 * idTenant giữ NGUYÊN giá trị cũ (idCallcenter, vd. "t0_tzZm7F", "r1Tlh85p@") – chốt 2026-12-10, cách A:
 * chữ, số, "@", "_", "-" (không có "." vì RTDB cấm "." trong key). Tách tenant khỏi tên collection theo HẬU TỐ cuối
 * (config | 9 chữ số | secrets | inbox | calls | agentLogs) – không theo "_" đầu tiên.
 */
const TENANT_RE = /^[A-Za-z0-9@_-]{1,64}$/;
export const SUFFIX_RE = /_(config|\d{9}|secrets|inbox|calls|agentLogs)$/;

export function assertTenant(t: string): string {
  if (!TENANT_RE.test(t)) throw new Error(`idTenant không hợp lệ: ${t}`);
  return t;
}

export const configColl = (t: string) => `${assertTenant(t)}_config`;

/** số giây kể từ mốc, 9 chữ số; trước mốc → 000000000 */
export function timeNumber(ms: number): string {
  if (ms < EPOCH_MS) return PRE_EPOCH;
  const n = Math.floor((ms - EPOCH_MS) / 1000);
  if (n > 999_999_999) throw new Error("timeNumber vượt 9 chữ số");
  return String(n).padStart(9, "0");
}

export const txColl = (t: string, tn: string) => `${assertTenant(t)}_${tn}`;

export function parseColl(name: string): { tenant: string; suffix: string } | null {
  const m = name.match(SUFFIX_RE);
  if (!m) return null;
  const tenant = name.slice(0, name.length - m[0].length);
  if (!TENANT_RE.test(tenant)) return null;
  return { tenant, suffix: m[1] };
}
