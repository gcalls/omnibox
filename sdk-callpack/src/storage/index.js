/**
 * Storage adapter – nơi SDK ghi call log. Plug and play: không truyền adapter thì SDK không ghi log
 * (insertCalllog trả về null). Adapter có sẵn (import riêng hoặc nạp file CDN riêng):
 *   - firestore: `@gcalls/web-sdk/build/storage/firestore` | `sdk.gcalls.co/callpack/firestore.js`
 *   - couchdb:   `@gcalls/web-sdk/build/storage/couchdb`   | `sdk.gcalls.co/callpack/couchdb.js`
 *
 * Một adapter là object:
 *   {
 *     name: string,
 *     connect(): Promise<any>,                  // gọi trong calllog.register()
 *     insertCalllog(data): Promise<any>,
 *     getCalllog(id): Promise<object|null>,
 *     getCalllogs(): Promise<object[]>,
 *     getCalllogsByIndex(selector): Promise<object[]>,   // selector kiểu Mango: {field: value | {$gt: v}}
 *     createIndex(fields): Promise<any>,
 *   }
 */
const REQUIRED = ["connect", "insertCalllog"];

export function assertStorage(storage) {
  if (!storage) return null;
  REQUIRED.forEach((fn) => {
    if (typeof storage[fn] !== "function") {
      throw new TypeError(`storage adapter thiếu hàm ${fn}()`);
    }
  });
  return storage;
}

/**
 * Registry cho bản CDN: file firestore.js / couchdb.js tự đăng ký vào `Calllog.storages`
 * nếu đã nạp jssip.js trước đó.
 */
export function registerStorage(name, factory) {
  const root = typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : null;
  if (root && root.Calllog) {
    root.Calllog.storages = root.Calllog.storages || {};
    root.Calllog.storages[name] = factory;
  }
  return factory;
}
