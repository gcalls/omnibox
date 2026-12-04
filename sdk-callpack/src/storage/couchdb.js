import pouchdb from "pouchdb";
import pouchdbFind from "pouchdb-find";

pouchdb.plugin(pouchdbFind);

/**
 * Storage adapter: PouchDB (IndexedDB trên trình duyệt) + sao chép lên CouchDB.
 * Giữ nguyên hành vi của SDK 1.x: lúc connect() đẩy toàn bộ DB local lên remote một lần,
 * riêng `isUAT` thì đồng bộ hai chiều liên tục.
 *
 * @param {object} config
 * @param {string} config.host     - URL CouchDB, vd. `http://localhost:5984`
 * @param {string} config.db       - tên database
 * @param {string} config.username - user CouchDB
 * @param {string} config.password - mật khẩu CouchDB
 * @param {boolean} [config.isUAT] - đồng bộ live hai chiều
 * @param {boolean} [config.debug] - log lỗi ra console
 */
export default function createCouchDBStorage(config) {
  if (!config || !config.host || !config.db) {
    throw new TypeError("couchdb storage: cần config.host và config.db");
  }
  let localDB = null;
  const debug = config.debug !== false;

  const connect = async () => {
    const host = String(config.host).replace(/\/+$/, "");
    const remoteDB = new pouchdb(`${host}/${config.db}`, {
      adapter: "http",
      auth: { username: config.username, password: config.password },
    });
    localDB = new pouchdb(config.db);

    localDB.replicate
      .to(remoteDB)
      .on("complete", () => {
        debug && console.log("couchdb storage: replication complete");
        if (config.isUAT) {
          localDB
            .sync(remoteDB, { live: true, retry: true })
            .on("paused", (info) => debug && console.log("couchdb storage: paused", info))
            .on("active", (info) => debug && console.log("couchdb storage: resumed", info))
            .on("error", (err) => debug && console.log("couchdb storage: sync error", err));
        }
      })
      .on("error", (err) => debug && console.log("couchdb storage: replication error", err));
    return localDB;
  };

  const ready = () => {
    if (!localDB) throw new Error("couchdb storage: chưa connect()");
    return localDB;
  };

  return {
    name: "couchdb",
    connect,
    insertCalllog: (data) => ready().put(data),
    getCalllog: async (id) => {
      try {
        return await ready().get(id);
      } catch (error) {
        debug && console.log(error);
        return null;
      }
    },
    getCalllogs: async () => {
      const rs = await ready().allDocs({ include_docs: true });
      return rs.rows.map((row) => row.doc);
    },
    getCalllogsByIndex: async (selector) => (await ready().find({ selector })).docs,
    createIndex: (fields) => ready().createIndex({ index: { fields } }),
    getLocalDB: () => localDB,
  };
}
