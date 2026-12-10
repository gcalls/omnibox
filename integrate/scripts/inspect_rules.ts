// Quy tắc che dữ liệu của inspect (sự cố 2026-12-10: giá trị `get_token_fields.Authorization` bị in ra log CI vì
// tên trường "Authorization" lọt bộ lọc cũ). Ba lớp: tên trường · nhánh chứa bí mật · giá trị trông như token.

/** tên trường nhạy cảm → không in giá trị */
export const SENSITIVE =
  /pass|pwd|secret|token|key|auth|signature|hash|credential|bearer|basic|client|private|cert|sid|email|mail|phone|name|address|note|content|url|uri|host|domain|ip|avatar|cookie|session|^id|id$/i;

/** nhánh chứa bí mật/thông tin khách: không bao giờ in giá trị bên trong (dù tên trường trông vô hại) */
export const SENSITIVE_BRANCH =
  /(^|\.)(fields|get_token_fields|replace_field_names|token|credentials?|secrets?|auth|headers?)(\.|\[|$)/i;

/** giá trị trông như token/khoá/chuỗi mã hoá → không in */
export const SECRET_VALUE = /^(basic|bearer)\s|eyJ[\w-]{10,}|^[A-Za-z0-9+/_=-]{24,}$|[a-f0-9]{32,}/i;
