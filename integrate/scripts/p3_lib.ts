// Hàm dùng chung cho script P3 – phần lõi nằm ở src/integrations/format.ts.
export { alive, brandOf, type D, formatOf, h, norm, splitUrl } from "../src/integrations/format.ts";
export const NON_SECRET = /^(host|domain|crmUrl|url|portalId|tenant|tenant_id|region|storeId|idShop)$/;

/** che chuỗi có dạng bí mật trong trường tự do (description, label…): token HubSpot pat-, Bearer/Basic, chuỗi dài */
export const redact = (s: string) =>
  s.replace(/pat-[A-Za-z0-9-]+/gi, "‹che›")
    .replace(/\b(Bearer|Basic)\s+\S+/gi, "$1 ‹che›")
    .replace(/\b[A-Za-z0-9_\-+/=]{24,}\b/g, "‹che›");
