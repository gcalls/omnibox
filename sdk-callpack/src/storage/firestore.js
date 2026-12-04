import { initializeApp, getApps } from "firebase/app";
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  query,
  where,
} from "firebase/firestore";
import { getAuth, signInWithCustomToken } from "firebase/auth";

const OPS = { $eq: "==", $ne: "!=", $gt: ">", $gte: ">=", $lt: "<", $lte: "<=", $in: "in", $nin: "not-in" };

/**
 * Đổi selector kiểu Mango (PouchDB/CouchDB) sang danh sách điều kiện Firestore [field, op, value].
 * Hỗ trợ so sánh bằng (`{a: 1}`) và các toán tử $eq $ne $gt $gte $lt $lte $in $nin.
 */
export function selectorToWheres(selector) {
  const wheres = [];
  Object.keys(selector || {}).forEach((field) => {
    const cond = selector[field];
    if (cond !== null && typeof cond === "object" && !Array.isArray(cond)) {
      Object.keys(cond).forEach((op) => {
        if (!OPS[op]) throw new TypeError(`firestore storage: không hỗ trợ toán tử ${op}`);
        wheres.push([field, OPS[op], cond[op]]);
      });
    } else {
      wheres.push([field, "==", cond]);
    }
  });
  return wheres;
}

/** Id tài liệu Firestore không được chứa "/". */
export const toDocId = (id) => String(id).replace(/\//g, "_");

/**
 * Storage adapter: Cloud Firestore (có cache offline IndexedDB trên trình duyệt).
 * Không có mật khẩu dùng chung: quyền ghi do Firebase Auth + Security Rules quyết định.
 *
 * @param {object} options
 * @param {object} [options.firebaseConfig]   - cấu hình web app Firebase (công khai theo thiết kế)
 * @param {object} [options.app]              - FirebaseApp đã khởi tạo (thay cho firebaseConfig)
 * @param {object} [options.firestore]        - Firestore đã khởi tạo (ưu tiên cao nhất)
 * @param {string} [options.collection]       - đường dẫn collection, mặc định "calllogs"
 *                                              (vd. `callcenters/${idCallcenter}/calllogs`)
 * @param {() => Promise<string>} [options.getCustomToken] - lấy Firebase custom token từ backend
 *                                              (đổi từ token Keycloak) để đăng nhập trước khi ghi
 * @param {boolean} [options.persistence]     - cache offline IndexedDB (mặc định: bật nếu có IndexedDB)
 * @param {boolean} [options.debug]
 */
export default function createFirestoreStorage(options = {}) {
  if (!options.firestore && !options.app && !options.firebaseConfig) {
    throw new TypeError("firestore storage: cần firestore, app hoặc firebaseConfig");
  }
  const path = options.collection || "calllogs";
  const debug = options.debug !== false;
  let db = null;

  const connect = async () => {
    if (options.firestore) {
      db = options.firestore;
    } else {
      const app = options.app || getApps()[0] || initializeApp(options.firebaseConfig);
      const usePersistence =
        options.persistence !== undefined ? options.persistence : typeof indexedDB !== "undefined";
      try {
        db = initializeFirestore(app, {
          ignoreUndefinedProperties: true,
          ...(usePersistence
            ? { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) }
            : {}),
        });
      } catch (error) {
        // Firestore của app này đã được khởi tạo ở nơi khác
        db = getFirestore(app);
      }
      if (options.getCustomToken) {
        const token = await options.getCustomToken();
        if (token) await signInWithCustomToken(getAuth(app), token);
      }
    }
    return db;
  };

  const ready = () => {
    if (!db) throw new Error("firestore storage: chưa connect()");
    return db;
  };

  return {
    name: "firestore",
    connect,
    insertCalllog: async (data) => {
      const id = toDocId(data._id || `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
      await setDoc(doc(ready(), path, id), { ...data, _id: id });
      return { ok: true, id };
    },
    getCalllog: async (id) => {
      try {
        const snap = await getDoc(doc(ready(), path, toDocId(id)));
        return snap.exists() ? snap.data() : null;
      } catch (error) {
        debug && console.log(error);
        return null;
      }
    },
    getCalllogs: async () => (await getDocs(collection(ready(), path))).docs.map((d) => d.data()),
    getCalllogsByIndex: async (selector) => {
      const wheres = selectorToWheres(selector).map(([f, op, v]) => where(f, op, v));
      return (await getDocs(query(collection(ready(), path), ...wheres))).docs.map((d) => d.data());
    },
    // Firestore tự tạo index một trường; index nhiều trường khai báo trong firestore.indexes.json
    createIndex: async () => ({ result: "exists" }),
    getFirestore: () => db,
  };
}
