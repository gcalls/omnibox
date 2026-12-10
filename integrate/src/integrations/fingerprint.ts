// Fingerprint connector (§10.12a): trong 1 tenant không có 2 connector giống hệt (host + định dạng endpoint +
// credential). Tính trong RAM rồi ghi thẳng – unique index `connector_fingerprint` chặn trùng (E11000), không đọc trước.
import { endpointFormat } from "./format.ts";

export interface FingerprintInput {
  /** host API đã thay biến (lowercase, bỏ ký tự vô hình) */
  hosts: string[];
  endpoints: Record<string, unknown>[];
  /** credential GỐC (chưa mã hoá) của từng account */
  credentials: Record<string, unknown>[];
}

const canon = (x: unknown): unknown =>
  Array.isArray(x)
    ? x.map(canon)
    : x && typeof x === "object"
    ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon((x as Record<string, unknown>)[k])]))
    : x;

/** hmac = HMAC-SHA256(ENCRYPTION_KEY, text) dạng hex – không lộ credential, tất định */
export async function connectorFingerprint(
  input: FingerprintInput,
  hmac: (text: string) => Promise<string>,
): Promise<string> {
  const hosts = [...new Set(input.hosts.map((h) => h.replace(/[​-‍﻿]/g, "").trim().toLowerCase()))]
    .filter(Boolean).sort();
  const formats = [...new Set(await Promise.all(input.endpoints.map(endpointFormat)))].sort();
  const creds = (await Promise.all(input.credentials.map((c) => hmac(JSON.stringify(canon(c)))))).sort();
  const d = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify({ hosts, formats, creds })),
  );
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
