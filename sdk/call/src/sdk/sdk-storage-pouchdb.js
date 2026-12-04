/**
 * PouchDB storage: call logs in the browser (IndexedDB), optionally replicated to CouchDB.
 *
 *   storage: {
 *     type: 'pouchdb',
 *     name: 'calllogs',                  // local database name
 *     options: {},                       // passed to new PouchDB(name, options), e.g. { adapter: 'memory' }
 *     remote: 'https://couch.example.com/calllogs'
 *          | { url, username, password }, // optional CouchDB replication
 *     replicate: 'push' | 'sync',        // push = local → remote (default), sync = both ways
 *   }
 */
const isDesignDoc = (doc) => !doc || String(doc._id).startsWith('_design/');

function strip(doc) {
  if (!doc) return doc;
  const { _rev, ...rest } = doc;
  return rest;
}

function matches(doc, selector) {
  return Object.keys(selector || {}).every((field) => {
    const cond = selector[field];
    const value = doc[field];
    if (cond === null || typeof cond !== 'object' || Array.isArray(cond)) return value === cond;
    return Object.keys(cond).every((op) => {
      const v = cond[op];
      switch (op) {
        case '$eq': return value === v;
        case '$ne': return value !== v;
        case '$gt': return value > v;
        case '$gte': return value >= v;
        case '$lt': return value < v;
        case '$lte': return value <= v;
        case '$in': return Array.isArray(v) && v.includes(value);
        case '$nin': return Array.isArray(v) && !v.includes(value);
        default: throw new TypeError(`pouchdb storage: unsupported operator ${op}`);
      }
    });
  });
}

export default function createPouchStorage(config = {}, context = {}) {
  const name = config.name || 'calllogs';
  const log = context.log || (() => {});
  let db = null;
  let replication = null;

  const ready = () => {
    if (!db) throw new Error('pouchdb storage: not connected');
    return db;
  };

  return {
    name: 'pouchdb',

    async connect() {
      const PouchDB = await context.requireLib('PouchDB');
      db = new PouchDB(name, config.options);
      if (typeof db.createIndex === 'function') {
        try {
          await db.createIndex({ index: { fields: ['start'] } });
        } catch (error) {
          log('pouchdb storage: createIndex failed', error);
        }
      }
      if (config.remote) {
        const remote = typeof config.remote === 'string' ? { url: config.remote } : config.remote;
        const remoteDb = new PouchDB(
          remote.url,
          remote.username ? { auth: { username: remote.username, password: remote.password } } : undefined,
        );
        const options = { live: true, retry: true };
        replication = config.replicate === 'sync' ? db.sync(remoteDb, options) : db.replicate.to(remoteDb, options);
        replication.on('error', (error) => log('pouchdb storage: replication error', error));
      }
      return db;
    },

    async save(record) {
      const doc = { ...record };
      try {
        doc._rev = (await ready().get(doc._id))._rev;
      } catch (error) {
        if (error.status !== 404) throw error;
      }
      const result = await ready().put(doc);
      return { ok: true, id: result.id };
    },

    async get(id) {
      try {
        return strip(await ready().get(id));
      } catch (error) {
        if (error.status === 404) return null;
        throw error;
      }
    },

    async list({ limit = 50 } = {}) {
      // _id starts with the start time, so descending _id order = newest first
      const result = await ready().allDocs({ include_docs: true, descending: true, limit: limit + 10 });
      return result.rows.map((row) => row.doc).filter((doc) => !isDesignDoc(doc)).slice(0, limit).map(strip);
    },

    async find(selector) {
      const database = ready();
      if (typeof database.find === 'function') {
        return (await database.find({ selector })).docs.map(strip);
      }
      const result = await database.allDocs({ include_docs: true });
      return result.rows.map((row) => row.doc).filter((doc) => !isDesignDoc(doc) && matches(doc, selector)).map(strip);
    },

    close() {
      if (replication) replication.cancel();
      replication = null;
    },

    /** The underlying PouchDB database (after connect). */
    getDatabase: () => db,
  };
}
