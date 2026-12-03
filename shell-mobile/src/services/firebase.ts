// Firebase (React Native Firebase v27, modular API): Analytics, Crashlytics, Performance Monitoring, Remote Config.
//
// Quyền riêng tư:
//   - src/firebase.json TẮT mọi thu thập mặc định. enableCollection() chỉ được gọi sau khi người dùng đồng ý Điều khoản
//     dịch vụ (components/Boot.tsx – lần đầu ở màn Điều khoản, các lần sau khi đã đồng ý).
//   - KHÔNG gửi số điện thoại, tên, email hay nội dung cuộc gọi lên Firebase: sự kiện chỉ mang loại thao tác.
//   - Analytics không dùng IDFA / Advertising ID (Podfile $RNFirebaseAnalyticsWithoutAdIdSupport,
//     firebase.json google_analytics_adid_collection_enabled = false).
// Mọi hàm nuốt lỗi: Firebase lỗi / chưa có file cấu hình thì app vẫn chạy bình thường.
import { getAnalytics, logEvent, logScreenView, setAnalyticsCollectionEnabled } from '@react-native-firebase/analytics';
import { getCrashlytics, log as crashLog, recordError, setCrashlyticsCollectionEnabled } from '@react-native-firebase/crashlytics';
import { getPerformance, trace } from '@react-native-firebase/perf';
import { fetchAndActivate, getRemoteConfig, getValue } from '@react-native-firebase/remote-config';

let enabled = false;

// Giá trị mặc định của Remote Config (dùng khi chưa tải được / chưa khai báo trên Firebase console)
const RC_DEFAULTS = {
  // Hiện hộp chọn Internet / SIM khi mở bằng link tel: (false: chuyển thẳng vào callbox)
  call_chooser_enabled: true,
};

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch (e) {
    return undefined;
  }
}

/** Bật thu thập Analytics / Crashlytics / Performance (sau khi người dùng đồng ý Điều khoản). Gọi nhiều lần không sao. */
export async function enableCollection(): Promise<void> {
  if (enabled) return;
  enabled = true;
  try {
    await setAnalyticsCollectionEnabled(getAnalytics(), true);
    await setCrashlyticsCollectionEnabled(getCrashlytics(), true);
    getPerformance().dataCollectionEnabled = true;
  } catch (e) {
    // Firebase chưa cấu hình – bỏ qua
  }
  initRemoteConfig();
}

/** Remote Config: đặt mặc định, tải + kích hoạt (tối đa 1 lần / giờ). */
async function initRemoteConfig(): Promise<void> {
  try {
    const rc = getRemoteConfig();
    rc.defaultConfig = RC_DEFAULTS;
    rc.settings = { minimumFetchIntervalMillis: 3600000, fetchTimeoutMillis: 60000 };
    await fetchAndActivate(rc);
  } catch (e) {
    // mất mạng / chưa cấu hình → dùng giá trị mặc định
  }
}

export function flag(key: keyof typeof RC_DEFAULTS): boolean {
  const v = safe(() => getValue(getRemoteConfig(), key).asBoolean());
  return v === undefined ? Boolean(RC_DEFAULTS[key]) : v;
}

type Params = Record<string, string | number | boolean>;

/** Sự kiện Analytics – KHÔNG truyền số điện thoại hay dữ liệu cá nhân vào params. */
export function track(name: string, params?: Params): void {
  if (!enabled) return;
  safe(() => logEvent(getAnalytics(), name, params));
}

export function screen(name: string): void {
  if (!enabled) return;
  safe(() => logScreenView(getAnalytics(), { screen_name: name, screen_class: name }));
}

/** Lỗi không làm văng app (vd. WebView không tải được) → Crashlytics (non-fatal). */
export function reportError(e: unknown, context: string): void {
  if (!enabled) return;
  safe(() => {
    const c = getCrashlytics();
    crashLog(c, context);
    recordError(c, e instanceof Error ? e : new Error(`${context}: ${String(e)}`));
  });
}

/** Trace Performance tự đặt tên; trả về hàm stop(). */
export function startTrace(name: string): () => void {
  if (!enabled) return () => {};
  const t = safe(() => trace(getPerformance(), name));
  if (!t) return () => {};
  safe(() => t.start());
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    safe(() => t.stop());
  };
}
