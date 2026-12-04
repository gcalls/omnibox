import createPouchStorage from './sdk-storage-pouchdb.js';
import createFirestoreStorage from './sdk-storage-firestore.js';

/**
 * Call log storage is optional and plug and play:
 *   storage: null                                     → nothing is stored (default)
 *   storage: { type: 'pouchdb', ... }                 → browser IndexedDB, optional CouchDB replication
 *   storage: { type: 'firestore', firebaseConfig, ... } → Cloud Firestore
 *   storage: { type: '<custom>' }                     → factory registered in Callpack.storages
 *   storage: adapter object                           → your own adapter
 *
 * Adapter contract:
 *   {
 *     name: string,
 *     connect(): Promise          required – called once, in the background, by start()
 *     save(record): Promise       required – insert or replace by record._id
 *     get(id): Promise<object|null>
 *     list({ limit }): Promise<object[]>     newest first
 *     find(selector): Promise<object[]>      Mango-style selector: { field: value | { $gte: v } }
 *     close(): void
 *   }
 * The library an adapter needs (PouchDB, firebase) is loaded on connect(), only when that adapter is used.
 */
export const storages = {
  pouchdb: createPouchStorage,
  firestore: createFirestoreStorage,
};

const REQUIRED = ['connect', 'save'];

export function assertAdapter(adapter) {
  REQUIRED.forEach((fn) => {
    if (!adapter || typeof adapter[fn] !== 'function') {
      throw new TypeError(`storage adapter must implement ${fn}()`);
    }
  });
  return adapter;
}

/** Turn the `storage` option into an adapter (null = no storage). Throws on invalid configuration. */
export function resolveStorage(spec, context) {
  if (!spec) return null;
  if (typeof spec === 'object' && typeof spec.save === 'function') return assertAdapter(spec);
  const config = typeof spec === 'string' ? { type: spec } : spec;
  const factory = storages[config.type];
  if (typeof factory !== 'function') {
    throw new TypeError(`unknown storage type "${config.type}" (available: ${Object.keys(storages).join(', ')})`);
  }
  return assertAdapter(factory(config, context));
}
