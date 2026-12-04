/**
 * Webhook: POST each call log record to a URL of your choice.
 *
 *   webhook: 'https://example.com/calllogs'
 *          | { url, method: 'POST', headers: { Authorization: '…' }, body: (record) => object, format: 'json' | 'slack' }
 *
 * format 'json' (default): the record as JSON. The browser sends it, so the endpoint must allow CORS for your page
 *   (Access-Control-Allow-Origin, and Access-Control-Allow-Headers: Content-Type).
 * format 'slack' (automatic for https://hooks.slack.com/…): a readable message `{ text }` sent as the form field
 *   `payload` – Slack incoming webhooks do not answer CORS, so the request is a "simple" no-cors POST: it is
 *   delivered but the page cannot read the answer (the webhook event reports status 0).
 */

/** Normalise the webhook option; null when not configured. */
export function resolveWebhook(spec) {
  if (!spec) return null;
  const config = typeof spec === 'string' ? { url: spec } : { ...spec };
  if (!config.url || typeof config.url !== 'string') throw new TypeError('webhook.url is required');
  if (!config.format) config.format = /^https:\/\/hooks\.slack\.com\//.test(config.url) ? 'slack' : 'json';
  if (config.format !== 'json' && config.format !== 'slack') throw new TypeError(`webhook.format must be "json" or "slack"`);
  return config;
}

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** One-line Slack message for a call log record. */
export function slackText(r) {
  const arrow = r.direction === 'incoming' ? '↙ incoming' : '↗ outgoing';
  const icon = r.status === 'answered' ? ':white_check_mark:' : r.status === 'missed' ? ':x:' : ':telephone_receiver:';
  const who = r.remote_name ? `${r.remote} (${r.remote_name})` : r.remote;
  const talk = r.status === 'answered' ? ` · ${mmss(r.duration || 0)}` : r.cause ? ` · ${r.cause}` : '';
  return `${icon} ${arrow} *${who}* · ${r.status}${talk} · ${r.local} · ${new Date(r.start).toISOString()}`;
}

/** Send one record. Resolves with the HTTP status; rejects on network / CORS errors and non-2xx answers. */
export async function sendWebhook(config, record, fetchImpl) {
  const doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!doFetch) throw new Error('fetch is not available');
  if (config.format === 'slack') {
    const message = typeof config.body === 'function' ? config.body(record) : { text: slackText(record) };
    await doFetch(config.url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `payload=${encodeURIComponent(JSON.stringify(message))}`,
      keepalive: true,
    });
    return 0; // opaque answer: delivered, status not readable from the page
  }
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
