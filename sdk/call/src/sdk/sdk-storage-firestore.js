/**
 * Cloud Firestore storage (Firebase JS SDK, namespaced "compat" API – the API of firestore.js).
 * No shared password in the page: write access is decided by Firebase Auth + Security Rules.
 *
 *   storage: {
 *     type: 'firestore',
 *     firebaseConfig: { apiKey, authDomain, projectId, appId },   // or app: an existing firebase app
 *     collection: 'calllogs',            // collection path, e.g. `tenants/${tenantId}/calllogs`
 *     getCustomToken: async () => token, // optional: sign in with a Firebase custom token from your backend
 *     persistence: true,                 // offline cache in IndexedDB (default: on when available)
 *     appName: 'callpack',               // firebase app name, keeps the SDK apart from your own app
 *   }
 */
const OPERATORS = { $eq: '==', $ne: '!=', $gt: '>', $gte: '>=', $lt: '<', $lte: '<=', $in: 'in', $nin: 'not-in' };

/** Mango-style selector → Firestore where clauses [field, op, value]. */
export function selectorToWheres(selector) {
  const wheres = [];
  Object.keys(selector || {}).forEach((field) => {
    const cond = selector[field];
    if (cond !== null && typeof cond === 'object' && !Array.isArray(cond)) {
      Object.keys(cond).forEach((op) => {
        if (!OPERATORS[op]) throw new TypeError(`firestore storage: unsupported operator ${op}`);
        wheres.push([field, OPERATORS[op], cond[op]]);
      });
    } else {
      wheres.push([field, '==', cond]);
    }
  });
  return wheres;
}

/** Firestore document ids cannot contain "/". */
export const toDocId = (id) => String(id).replace(/\//g, '_');

export default function createFirestoreStorage(config = {}, context = {}) {
  if (!config.app && !config.firebaseConfig) {
    throw new TypeError('firestore storage: firebaseConfig (or app) is required');
  }
  const path = config.collection || 'calllogs';
  const log = context.log || (() => {});
  let db = null;

  const ready = () => {
    if (!db) throw new Error('firestore storage: not connected');
    return db;
  };
  const data = (snapshot) => snapshot.data();

  return {
    name: 'firestore',

    async connect() {
      let app = config.app;
      if (!app) {
        const firebase = await context.requireLib('firebase');
        const appName = config.appName || 'callpack';
        app = (firebase.apps || []).find((a) => a.name === appName) || firebase.initializeApp(config.firebaseConfig, appName);
      }
      db = app.firestore();
      try {
        db.settings({ ignoreUndefinedProperties: true, merge: true });
      } catch (error) {
        log('firestore storage: settings already applied', error);
      }
      const persistence = config.persistence !== undefined ? config.persistence : typeof indexedDB !== 'undefined';
      if (persistence) {
        try {
          await db.enablePersistence({ synchronizeTabs: true });
        } catch (error) {
          log('firestore storage: offline persistence unavailable', error);
        }
      }
      if (config.getCustomToken) {
        const token = await config.getCustomToken();
        if (token) await app.auth().signInWithCustomToken(token);
      }
      return db;
    },

    async save(record) {
      const id = toDocId(record._id);
      await ready().collection(path).doc(id).set({ ...record, _id: id });
      return { ok: true, id };
    },

    async get(id) {
      const snapshot = await ready().collection(path).doc(toDocId(id)).get();
      return snapshot.exists ? snapshot.data() : null;
    },

    async list({ limit = 50 } = {}) {
      return (await ready().collection(path).orderBy('start', 'desc').limit(limit).get()).docs.map(data);
    },

    async find(selector) {
      let query = ready().collection(path);
      selectorToWheres(selector).forEach(([field, op, value]) => {
        query = query.where(field, op, value);
      });
      return (await query.get()).docs.map(data);
    },

    close() {},

    /** The underlying Firestore instance (after connect). */
    getDatabase: () => db,
  };
}
