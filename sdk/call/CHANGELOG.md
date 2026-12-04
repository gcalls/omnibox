# Changelog

All notable changes to sdk-callpack. Versions follow [Semantic Versioning](https://semver.org/).
Each released version is available at `https://sdk.gcalls.co/call/<version>/sdk-callpack.js` and as
`https://sdk.gcalls.co/call/download/sdk-call-<version>.zip`.

## [2.1.0] - 2026-12-04

### Added
- `webhook` option: POST each call log record as JSON to your URL (`'https://…'` or `{ url, headers, method, body }`),
  with a `webhook` event (`sent` / `error`). The endpoint must allow CORS for your page.
- Slack incoming webhooks: `https://hooks.slack.com/…` URLs (or `format: 'slack'`) get a one-line message
  (direction, number, status, talk time) sent as a no-cors form post, since Slack does not answer CORS.
- `isCalllogEnabled()`.
- Live demo: call popup (calling / incoming / in call) with answer, hang up, mute, hold and transfer, and a call timer;
  Webhook URL field.

### Changed
- Call logs are built only when something uses them – a storage, a webhook or an `on('calllog')` handler. Without
  one, no SIP header is captured and nothing is kept per call. Register `on('calllog')` before the call starts.
- Pages load their assets with `?v=<version>`, so a release is never mixed with files cached from the previous one.

## [2.0.1] - 2026-12-04

### Added
- `requestMedia()`, `hasMedia()`, `releaseMedia()` and the `media` event (`request` / `granted` / `denied`):
  ask for the microphone up front; `call()` and `answer()` reuse the granted stream.

### Fixed
- Live demo: a call no longer hangs silently while the browser's microphone prompt is pending. The demo asks for
  the microphone on "Connect", shows a **Mic** status, and calls only once the microphone is granted (with a clear
  message when it is blocked).

## [2.0.0] - 2026-12-04

### Added
- One file to include: `sdk-callpack.js` (global `Callpack`). JsSIP, PouchDB and Firebase are separate,
  unmodified files (`jssip.js`, `pouchdb.js`, `firestore.js`) loaded on demand from the same folder.
- Plug and play call log storage: `storage: null` (default), `{ type: 'pouchdb' }` (IndexedDB, optional
  CouchDB replication), `{ type: 'firestore' }` (Cloud Firestore, optional custom-token sign-in) or your own adapter.
- One call log record per finished call (`calllog` event), saved automatically when a storage is set;
  `listCalllogs()`, `getCalllog()`, `findCalllogs()`.
- `captureHeaders`: copy chosen SIP headers (INVITE, 18x/200 responses, BYE) into the call log.
- Hold / unhold, mute / unmute, DTMF, blind transfer, reject; events for every UA and call state.
- Landing page, live demo and versioned CDN / zip downloads.

### Changed
- New neutral API (`new Callpack({ sip, media, storage, calllog })`, `start()`, `call()`, `answer()`, `hangup()`).
  Not compatible with 1.x.
- Libraries updated: JsSIP 3.14.0, PouchDB 9.0.0, Firebase JS SDK 13.4.0.

### Removed
- PouchDB / CouchDB is no longer required to register.
- Vendor-specific SIP headers, recording-URL rewriting, webhook module and `localStorage` side effects of 1.x.
