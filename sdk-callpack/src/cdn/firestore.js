// Entry CDN: sdk.gcalls.co/callpack/firestore.js → `CallpackFirestore` và `Calllog.storages.firestore`
// (nạp sau jssip.js). Dùng: new Calllog({ ..., storage: Calllog.storages.firestore({ firebaseConfig, ... }) })
import createFirestoreStorage from "../storage/firestore";
import { registerStorage } from "../storage/index";

export default registerStorage("firestore", createFirestoreStorage);
