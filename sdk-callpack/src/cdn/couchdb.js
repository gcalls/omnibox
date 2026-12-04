// Entry CDN: sdk.gcalls.co/callpack/couchdb.js → `CallpackCouchDB` và `Calllog.storages.couchdb`
// (nạp sau jssip.js). Dùng: new Calllog({ ..., storage: Calllog.storages.couchdb({ host, db, username, password }) })
import createCouchDBStorage from "../storage/couchdb";
import { registerStorage } from "../storage/index";

export default registerStorage("couchdb", createCouchDBStorage);
