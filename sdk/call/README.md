# sdk-callpack

Browser calling SDK: SIP over WebSocket ([JsSIP](https://jssip.net)) + WebRTC, with optional, plug-and-play call log
storage (PouchDB, Firestore, your own, or none).

- **One file to include:** `sdk-callpack.js` (global `Callpack`).
- **Third-party libraries stay pure:** `jssip.js`, `pouchdb.js`, `firestore.js` are the libraries' own builds,
  unmodified, loaded on demand from the same folder. A storage library is downloaded only if you use that storage.
- Website, live demo, changelog and downloads: <https://sdk.gcalls.co/call/>

## Install

### CDN

```html
<script src="https://sdk.gcalls.co/call/sdk-callpack.js"></script>          <!-- latest -->
<script src="https://sdk.gcalls.co/call/2.0.0/sdk-callpack.js"></script>    <!-- pinned version (recommended) -->
```

### Download

Get `sdk-call-<version>.zip` from <https://sdk.gcalls.co/call/#versions>, put the folder on your site and include
`sdk-callpack.js`. Keep the other `.js` files next to it.

### Bundlers

`sdk-callpack.js` is also a CommonJS module. Pass the libraries yourself (they are then not downloaded):

```js
import Callpack from './vendor/sdk-call/sdk-callpack.js';
import * as JsSIP from 'jssip';
const phone = new Callpack({ libs: { JsSIP }, sip: { … } });
```

## Quick start

```js
const phone = new Callpack({
  sip: {
    uri: 'sip:101@pbx.example.com',
    password: 'secret',
    sockets: ['wss://pbx.example.com:7443'],
  },
});

phone.on('registered', () => console.log('ready'));
phone.on('incoming', (session) => phone.answer());
phone.on('ended', () => console.log('call ended'));
phone.on('calllog', (record) => console.log(record)); // one record per finished call

await phone.start();
phone.call('0900000000');
```

**Microphone.** Call `requestMedia()` from a user click (for example your "Connect" button) so the browser shows
its permission prompt at once; `call()` and `answer()` then reuse that stream. Without it, the browser asks only
when the call starts, and while that prompt is pending (or hidden in a background tab) the call waits silently and
nothing reaches the PBX.

```js
connectButton.onclick = async () => {
  await phone.start();
  try {
    await phone.requestMedia();          // media events: request → granted | denied
  } catch (error) {
    alert('Please allow the microphone for this site');
  }
};
```

## Call log: only when you use it

A call log record is built only when something uses it: a `storage`, a `webhook`, or an `on('calllog')` handler
registered before the call. With none of them, the SDK captures no SIP header and keeps nothing per call.

```js
new Callpack({
  sip,
  webhook: 'https://example.com/calllogs',                       // POST the record as JSON
  // webhook: { url, headers: { Authorization: 'Bearer …' }, body: (r) => ({ text: `${r.remote} ${r.status}` }) },
});
phone.on('webhook', (e) => console.log(e.type, e.status || e.error));
```

The browser sends the request, so the endpoint must allow CORS for your page (`Access-Control-Allow-Origin` and
`Access-Control-Allow-Headers: Content-Type`).

**Slack**: an incoming webhook URL (`https://hooks.slack.com/services/…`) is detected automatically (`format: 'slack'`):
the SDK posts a one-line message such as `↗ outgoing *0983211849* · answered · 1:30`. Slack does not answer CORS, so
this is a no-cors post – delivered, but the `webhook` event reports `status: 0`. Keep the URL private: anyone who has it
can post to the channel.

## Call log storage (optional)

| `storage` | Where records go | Loads |
| --- | --- | --- |
| `null` (default) | nowhere – use the `calllog` event | – |
| `{ type: 'pouchdb' }` | browser IndexedDB | `pouchdb.js` |
| `{ type: 'pouchdb', remote: 'https://couch.example.com/calllogs' }` | IndexedDB, replicated to CouchDB | `pouchdb.js` |
| `{ type: 'firestore', firebaseConfig, collection }` | Cloud Firestore | `firestore.js` |
| your adapter object | anywhere | – |

```js
storage: {
  type: 'pouchdb',
  name: 'calllogs',
  remote: { url: 'https://couch.example.com/calllogs', username: 'u', password: 'p' }, // optional
  replicate: 'push', // or 'sync'
}

storage: {
  type: 'firestore',
  firebaseConfig: { apiKey: '…', authDomain: '…', projectId: '…', appId: '…' },
  collection: `tenants/${tenantId}/calllogs`,
  getCustomToken: () => fetch('/firebase-token').then((r) => r.text()), // optional
}
```

Firestore access is controlled by Firebase Auth and Security Rules – see `firestore.rules` for a per-tenant example.
Storage connects in the background: if it fails you get a `storage` event with `type: 'error'`, calling keeps working.

Read records back: `await phone.listCalllogs({ limit: 50 })`, `getCalllog(id)`,
`findCalllogs({ direction: 'incoming', status: 'missed' })` (selector operators: `$eq $ne $gt $gte $lt $lte $in $nin`).

Your own adapter: `{ name, connect(), save(record), get(id), list({ limit }), find(selector), close() }`
(`connect` and `save` are required), or register a type: `Callpack.storages.mydb = (config, context) => adapter`.

### Record

```js
{
  _id: '1764806400000-a84b4c76e66710', call_id: 'a84b4c76e66710',
  direction: 'outgoing', local: '101@pbx.example.com', remote: '0900000000', remote_name: '',
  status: 'answered',      // answered | missed | canceled | busy | no-answer | rejected | not-found | failed
  cause: '', originator: 'remote',
  start: 1764806400000, answer: 1764806405000, end: 1764806465000, duration: 60,
  headers: { 'X-Record-Id': '…' },  // calllog.captureHeaders
  // + calllog.extra fields
}
```

## Options

| Option | Default | |
| --- | --- | --- |
| `sip.uri`, `sip.password`, `sip.sockets` | – | required |
| `sip.displayName`, `sip.authorizationUser` | – | |
| `sip.register` | `true` | REGISTER on `start()` |
| `sip.extraHeaders` | `[]` | added to every outgoing call |
| `sip.iceServers` | public STUN | |
| `sip.ua` | `{}` | extra [JsSIP UA configuration](https://jssip.net/documentation/3.x/api/ua_configuration_parameters/) |
| `media` | `{ audio: true, video: false }` | |
| `storage` | `null` | see above |
| `calllog.autoSave` | `true` | save each record to the storage |
| `calllog.captureHeaders` | `[]` | SIP headers copied into `record.headers` |
| `calllog.extra` | `null` | object or `(record) => object` merged into each record |
| `audio` | `'auto'` | remote audio: `'auto'`, an `<audio>` element, or `false` |
| `libs` | – | `{ JsSIP, PouchDB, firebase }` instead of loading files |
| `baseUrl` | folder of `sdk-callpack.js` | where `jssip.js`, `pouchdb.js`, `firestore.js` are |
| `debug` | `false` | log to the console |

## API

`start()`, `stop()`, `register()`, `unregister()`, `isConnected()`, `isRegistered()`,
`call(target, { extraHeaders, media })`, `answer()`, `reject(statusCode)`, `hangup()`, `hold()`, `unhold()`,
`mute()`, `unmute()`, `isMuted()`, `sendDTMF(tones)`, `transfer(target)`, `getSession()`, `getUA()`,
`setStorage(spec)`, `getStorage()`, `saveCalllog(record)`, `getCalllog(id)`, `listCalllogs()`, `findCalllogs()`,
`requestMedia(constraints)`, `hasMedia()`, `releaseMedia()`, `isCalllogEnabled()`,
`configure(options)`, `destroy()`, `on/once/off(event, handler)`.

Events: `connecting`, `connected`, `disconnected`, `registered`, `unregistered`, `registrationFailed`,
`incoming`, `outgoing`, `progress`, `accepted`, `confirmed`, `ended`, `failed`, `hold`, `unhold`, `muted`,
`unmuted`, `newDTMF`, `refer`, `track`, `message`, `calllog`, `storage`, `media`, `webhook`, `error`.

## Development

```bash
npm install
npm test          # node --test
npm run build     # dist/: sdk-callpack.js + jssip.js, pouchdb.js, firestore.js + licenses
npm run site      # ../public/call/: landing page, demo, versions
npm run serve     # build + site + http://localhost:8080/call/
```

Source: `src/sdk-callpack.js` is the only entry; every task is a module in `src/sdk/sdk-*.js`.
Release flow and hosting: see `../README.md`.

## License

MIT. Bundled third-party libraries keep their licenses (JsSIP: MIT, PouchDB and Firebase: Apache-2.0) –
see `THIRD-PARTY-NOTICES.txt` in the download.
