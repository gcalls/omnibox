/**
 * Third-party libraries are never bundled into sdk-callpack.js. They are resolved, in order, from:
 *   1. options.libs.<name>          (bundlers / npm: pass the module yourself)
 *   2. the global variable          (already loaded with a <script> tag)
 *   3. options.baseUrl + file       (lazy-loaded <script>)
 *   4. the folder sdk-callpack.js was loaded from (CDN or unzipped download)
 */
const root = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : {};

export const LIBRARIES = {
  JsSIP: { file: 'jssip.js', global: 'JsSIP' },
  PouchDB: { file: 'pouchdb.js', global: 'PouchDB' },
  firebase: { file: 'firestore.js', global: 'firebase' },
};

// Must run while the <script> is being evaluated: document.currentScript is null afterwards.
export const scriptBase = (() => {
  try {
    const script = typeof document !== 'undefined' && document.currentScript;
    return script && script.src ? script.src.replace(/[^/]*(?:[?#].*)?$/, '') : '';
  } catch (error) {
    return '';
  }
})();

const loading = Object.create(null);

export function loadScript(url) {
  if (loading[url]) return loading[url];
  loading[url] = new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error(`Cannot load ${url}: no document (pass options.libs instead)`));
      return;
    }
    const el = document.createElement('script');
    el.src = url;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      delete loading[url];
      reject(new Error(`Cannot load ${url}`));
    };
    (document.head || document.documentElement).appendChild(el);
  });
  return loading[url];
}

export async function requireLib(name, { libs, baseUrl } = {}) {
  const spec = LIBRARIES[name];
  if (!spec) throw new TypeError(`Unknown library ${name}`);
  if (libs && libs[name]) return libs[name];
  if (root[spec.global]) return root[spec.global];
  const base = baseUrl || scriptBase;
  if (!base) {
    throw new Error(`${name} is not available: load ${spec.file} first, or pass options.libs.${name} / options.baseUrl`);
  }
  await loadScript(base.replace(/\/?$/, '/') + spec.file);
  if (!root[spec.global]) throw new Error(`${spec.file} was loaded but did not define ${spec.global}`);
  return root[spec.global];
}
