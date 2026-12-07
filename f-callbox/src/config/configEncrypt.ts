// Cấu hình theo server mobile (mobileDomain, recordHost, keycloak) – thông tin công khai, không còn mã hoá.
// Trước đây: package riêng @gcalls/gcallsconfig (AES, khoá REACT_APP_CONFIG_KEY nằm ngay trong bundle JS nên không bảo
// vệ được gì) kèm cả mật khẩu CouchDB. Giờ: src/config/servers.json, copy từ 1config/json/servers.json bởi 1config/cp.sh
// (file bị .gitignore chặn). Không chứa mật khẩu: call log ghi Firestore (src/lib/firestoreCalllogs.js).
import servers from './servers.json';

/** Cấu hình theo server mobile, khoá = URL server (vd. "https://mobile.gcalls.co"). */
export function getConfig(): any {
    return servers;
}
