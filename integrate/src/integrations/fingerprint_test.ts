import { notStrictEqual as ne, strictEqual as is } from "node:assert";
import { connectorFingerprint } from "./fingerprint.ts";
import { Secrets } from "../crypto.ts";

const sec = new Secrets(btoa(String.fromCharCode(...new Uint8Array(32).fill(3))));
const hmac = (t: string) => sec.hmac(t);
const base = {
  hosts: ["https://acme.freshdesk.com"],
  endpoints: [
    { name: "a", method: "GET", url: "https://{domain}.freshdesk.com/api/v2/contacts?phone={phone}" },
    {
      name: "b",
      method: "POST",
      url: "https://{domain}.freshdesk.com/api/v2/tickets",
      parameters: { subject: "body" },
    },
  ],
  credentials: [{ apiKey: "k1" }],
};

Deno.test("fingerprint: không phụ thuộc thứ tự, chữ hoa host, ký tự vô hình, thứ tự khoá credential", async () => {
  const a = await connectorFingerprint(base, hmac);
  const b = await connectorFingerprint({
    hosts: ["HTTPS://ACME.freshdesk.com​"],
    endpoints: [...base.endpoints].reverse(),
    credentials: [{ apiKey: "k1" }],
  }, hmac);
  is(a, b);
  is(a.length, 64);
});

Deno.test("fingerprint: khác host / định dạng / credential → khác", async () => {
  const a = await connectorFingerprint(base, hmac);
  ne(a, await connectorFingerprint({ ...base, hosts: ["https://other.freshdesk.com"] }, hmac));
  ne(a, await connectorFingerprint({ ...base, credentials: [{ apiKey: "k2" }] }, hmac));
  ne(
    a,
    await connectorFingerprint({
      ...base,
      endpoints: [{ ...base.endpoints[0] }, {
        ...base.endpoints[1],
        parameters: { subject: "body", type: "body" },
      }],
    }, hmac),
  );
});
