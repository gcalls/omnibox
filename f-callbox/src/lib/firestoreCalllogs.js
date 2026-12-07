/**
 * Call log trên Firestore – một collection cho mỗi SIP domain (tổng đài / tenant).
 *
 *   SIP 1007@2-gcalls.gcalls.vn:50061  →  domain 2-gcalls.gcalls.vn (bỏ cổng, chữ thường)
 *   alias (REACT_APP_SIP_DOMAIN_ALIASES)  →  domain gốc, nên mọi alias của cùng tổng đài chung 1 collection
 *   collection: sip/<domain gốc>/calllogs
 *
 * Cấu hình (.env, từ 1config/env/*.env – đều là thông tin công khai, quyền ghi do Firestore Security Rules quyết định):
 *   REACT_APP_FIREBASE_CONFIG       JSON web config của Firebase app "callbox" (apiKey, authDomain, projectId, appId…)
 *   REACT_APP_SIP_DOMAIN_ALIASES    JSON { "alias.domain": "domain.goc" }   (tuỳ chọn)
 * Thiếu REACT_APP_FIREBASE_CONFIG → không ghi call log lên Firestore (callbox vẫn gọi được bình thường).
 */
function parseJson(text, fallback) {
  if (!text) return fallback;
  try {
    return JSON.parse(text);
  } catch (error) {
    console.error('[callbox] JSON cấu hình không hợp lệ:', error.message);
    return fallback;
  }
}

const firebaseConfig = parseJson(process.env.REACT_APP_FIREBASE_CONFIG, null);
const aliases = Object.fromEntries(
  Object.entries(parseJson(process.env.REACT_APP_SIP_DOMAIN_ALIASES, {}) || {}).map(([k, v]) => [String(k).toLowerCase(), String(v).toLowerCase()]),
);

/** "2-gcalls.gcalls.vn:50061" | "sip:1007@Host:5060" → "2-gcalls.gcalls.vn" (đã quy về domain gốc qua bảng alias). */
export function sipDomain(proxyOrUri) {
  let host = String(proxyOrUri || '').trim().toLowerCase();
  host = host.replace(/^sips?:/, '');
  if (host.includes('@')) host = host.split('@').pop();
  host = host.replace(/[;?].*$/, '').replace(/:\d+$/, '');
  return aliases[host] || host;
}

/** Spec storage cho sdk-callpack (hoặc null khi chưa cấu hình Firestore / chưa có SIP domain). */
export function calllogCollection(configuration) {
  const domain = sipDomain(configuration && configuration.proxy);
  if (!firebaseConfig || !domain || domain.includes('/')) return null;
  return {
    type: 'firestore',
    firebaseConfig,
    appName: 'callbox',
    collection: `sip/${domain}/calllogs`,
  };
}
