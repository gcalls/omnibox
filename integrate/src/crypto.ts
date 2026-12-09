// Mã hoá bí mật khi lưu (§10.2): AES-256-GCM, khoá ENCRYPTION_KEY (base64 32 byte).
// Định dạng: "enc:v1:<iv base64>:<ciphertext base64>" – nhận ra được, giải mã lại được, đổi khoá thì mã hoá lại.

const PREFIX = "enc:v1:";
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export class Secrets {
  private key?: Promise<CryptoKey>;
  constructor(private rawKey: string) {}

  private k(): Promise<CryptoKey> {
    if (!this.rawKey) throw new Error("ENCRYPTION_KEY chưa cấu hình");
    const raw = unb64(this.rawKey);
    if (raw.length !== 32) throw new Error("ENCRYPTION_KEY phải là base64 của 32 byte");
    this.key ??= crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
    return this.key;
  }

  static isEncrypted(v: unknown): v is string {
    return typeof v === "string" && v.startsWith(PREFIX);
  }

  async encrypt(plain: string): Promise<string> {
    if (Secrets.isEncrypted(plain)) return plain;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await this.k(), new TextEncoder().encode(plain)),
    );
    return `${PREFIX}${b64(iv)}:${b64(ct)}`;
  }

  async decrypt(value: string): Promise<string> {
    if (!Secrets.isEncrypted(value)) return value;
    const [iv, ct] = value.slice(PREFIX.length).split(":");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await this.k(), unb64(ct));
    return new TextDecoder().decode(pt);
  }

  /** mã hoá mọi giá trị chuỗi trong một object phẳng (vd. integrator.fields) */
  async encryptFields(fields: Record<string, unknown>): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) out[k] = typeof v === "string" ? await this.encrypt(v) : v;
    return out;
  }
}

/** so sánh hằng thời gian (apiKey) */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
