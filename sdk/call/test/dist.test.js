// Smoke test of the built files (npm run build first; skipped when dist/ is missing):
// load dist/sdk-callpack.js like a <script> tag and let it lazy-load the vendor files next to it.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const skip = !fs.existsSync(path.join(dist, 'sdk-callpack.js')) && 'run npm run build first';
const BASE = 'https://cdn.test/call/';

function browser() {
  const loaded = [];
  const sockets = [];
  const context = {
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Promise,
    navigator: { userAgent: 'node' },
    location: { href: 'https://app.test/' },
    crypto: globalThis.crypto,
    TextEncoder,
    TextDecoder,
    fetch: globalThis.fetch,
    Headers: globalThis.Headers,
    AbortController,
  };
  context.window = context;
  context.self = context;
  context.globalThis = context;
  context.WebSocket = class {
    constructor(url) {
      this.url = url;
      sockets.push(url);
    }
    close() {}
  };
  context.document = {
    currentScript: { src: `${BASE}sdk-callpack.js?v=1` },
    head: {
      appendChild(el) {
        const file = el.src.slice(BASE.length);
        loaded.push(file);
        vm.runInContext(fs.readFileSync(path.join(dist, file), 'utf8'), context, { filename: file });
        setTimeout(() => el.onload(), 0);
      },
    },
    createElement: () => ({}),
    addEventListener() {},
  };
  context.addEventListener = () => {};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(dist, 'sdk-callpack.js'), 'utf8'), context, { filename: 'sdk-callpack.js' });
  context.document.currentScript = null;
  return { context, loaded, sockets };
}

describe('dist', { skip }, () => {
  test('sdk-callpack.js defines the global Callpack and contains no third-party code', () => {
    const { context, loaded } = browser();
    assert.equal(typeof context.Callpack, 'function');
    assert.equal(context.Callpack.version, JSON.parse(fs.readFileSync(path.join(dist, 'build.json'))).version);
    assert.deepEqual(loaded, []);
    const code = fs.readFileSync(path.join(dist, 'sdk-callpack.js'), 'utf8');
    assert.ok(code.length < 40 * 1024, 'sdk-callpack.js should stay small');
    assert.ok(!/PouchDB\.plugin|sdp-transform|initializeApp\(\w+,\w+\)\{/.test(code));
  });

  test('start() lazy-loads jssip.js from the same folder and opens the WebSocket', async () => {
    const { context, loaded, sockets } = browser();
    const phone = new context.Callpack({ sip: { uri: 'sip:101@pbx.test', password: 'x', sockets: ['wss://pbx.test:7443'] } });
    await phone.start();
    assert.deepEqual(loaded, ['jssip.js']);
    assert.equal(typeof context.JsSIP.UA, 'function');
    assert.equal(phone.getUA()._configuration.uri.toString(), 'sip:101@pbx.test');
    assert.deepEqual(sockets, ['wss://pbx.test:7443']);
    phone.stop();
  });

  test('pouchdb.js and firestore.js are loaded only when that storage is used', async () => {
    const { context, loaded } = browser();
    const pouch = new context.Callpack({ storage: { type: 'pouchdb' } });
    await context.Callpack.loadScript(`${BASE}pouchdb.js`);
    assert.equal(typeof context.PouchDB, 'function');
    assert.equal(typeof context.PouchDB.prototype.find, 'function', 'pouchdb-find plugin installed');
    await context.Callpack.loadScript(`${BASE}firestore.js`);
    assert.equal(typeof context.firebase.initializeApp, 'function');
    assert.equal(typeof context.firebase.firestore, 'function');
    assert.equal(typeof context.firebase.auth, 'function');
    assert.deepEqual(loaded, ['pouchdb.js', 'firestore.js']);
    assert.ok(pouch.getStorage());
  });
});
