/**
 * Webhook: POST each call log record as JSON to a URL of your choice.
 *
 *   webhook: 'https://example.com/calllogs'
 *          | { url, method: 'POST', headers: { Authorization: '…' }, body: (record) => object }
 *
 * The request is sent from the browser, so the endpoint must allow CORS for your page's origin
 * (Access-Control-Allow-Origin, and Access-Control-Allow-Headers: Content-Type for JSON).
 */

/** Normalise the webhook option; null when not configured. */
export function resolveWebhook(spec) {
  if (!spec) return null;
  const config = typeof spec === 'string' ? { url: spec } : { ...spec };
  if (!config.url || typeof config.url !== 'string') throw new TypeError('webhook.url is required');
  return config;
}

/** Send one record. Resolves with the HTTP status; rejects on network / CORS errors and non-2xx answers. */
export async function sendWebhook(config, record, fetchImpl) {
  const doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!doFetch) throw new Error('fetch is not available');
  const payload = typeof config.body === 'function' ? config.body(record) : record;
  const response = await doFetch(config.url, {
    method: config.method || 'POST',
    headers: { 'Content-Type': 'application/json', ...(config.headers || {}) },
    body: JSON.stringify(payload),
    keepalive: true, // still delivered when the page closes right after the call
  });
  if (!response.ok) throw new Error(`webhook answered HTTP ${response.status}`);
  return response.status;
}
