# Changelog

All notable changes to sdk-callpack. Versions follow [Semantic Versioning](https://semver.org/).
Each released version is available at `https://sdk.gcalls.co/call/<version>/sdk-callpack.js` and as
`https://sdk.gcalls.co/call/download/sdk-call-<version>.zip`.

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
