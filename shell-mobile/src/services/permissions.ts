// Quyền thiết bị Omnibox cần, kèm lý do hiển thị ở màn hình cấp quyền lần đầu (components/Boot.tsx).
// Mọi yêu cầu quyền đi qua requestWithOverlay(): trong lúc hộp thoại hệ thống hiện, app phủ lớp tím mờ có mũi tên
// chỉ vào nút cho phép (components/PermissionOverlay.tsx). Chỉ xin quyền app thật sự dùng.
import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

// Không còn quyền thông báo: Omnibox chỉ gọi ra / gửi SMS, đã bỏ thông báo và badge (1.1.0)
export type PermissionKey = 'microphone' | 'nearby';
export type PermissionStatus = 'granted' | 'denied' | 'undetermined';

export interface PermissionItem {
  key: PermissionKey;
  icon: string;
  title: string;
  reason: string;
}

const vi = (() => {
  try {
    return /^vi/i.test(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch (e) {
    return false;
  }
})();

const TEXT: Record<PermissionKey, { icon: string; title: string; reason: string }> = vi
  ? {
      microphone: { icon: '🎙️', title: 'Micro', reason: 'Để bạn nói chuyện khi gọi và nghe máy qua tổng đài Gcalls.' },
      nearby: { icon: '🎧', title: 'Thiết bị lân cận (Bluetooth)', reason: 'Để kết nối tai nghe Bluetooth trong cuộc gọi. Omnibox không dò tìm vị trí của bạn.' },
    }
  : {
      microphone: { icon: '🎙️', title: 'Microphone', reason: 'So you can talk on calls through the Gcalls call center.' },
      nearby: { icon: '🎧', title: 'Nearby devices (Bluetooth)', reason: 'To use your Bluetooth headset during calls. Omnibox does not use your location.' },
    };

const { LocalStorageIosModule } = NativeModules;
const apiLevel = Platform.OS === 'android' ? Number(Platform.Version) : 0;

/** Quyền áp dụng cho nền tảng/phiên bản hệ điều hành hiện tại. */
function applicable(): PermissionKey[] {
  if (Platform.OS === 'ios') return ['microphone'];
  const keys: PermissionKey[] = ['microphone'];
  if (apiLevel >= 31) keys.push('nearby');
  return keys;
}

const ANDROID_PERMISSION: Record<PermissionKey, string> = {
  microphone: PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
  nearby: PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
};

export async function status(key: PermissionKey): Promise<PermissionStatus> {
  try {
    if (Platform.OS === 'android') {
      return (await PermissionsAndroid.check(ANDROID_PERMISSION[key] as any)) ? 'granted' : 'undetermined';
    }
    return await LocalStorageIosModule.microphonePermission();
  } catch (e) {
    return 'undetermined';
  }
}

/** Quyền còn thiếu và còn hỏi được (iOS: đã từ chối thì hệ thống không hỏi lại – bỏ qua). */
export async function missing(): Promise<PermissionItem[]> {
  const out: PermissionItem[] = [];
  for (const key of applicable()) {
    if ((await status(key)) !== 'granted' && !(Platform.OS === 'ios' && (await status(key)) === 'denied')) {
      out.push({ key, ...TEXT[key] });
    }
  }
  return out;
}

// ---- Lớp phủ khi hộp thoại hệ thống hiện -------------------------------------------------------
type Listener = (visible: boolean) => void;
const listeners = new Set<Listener>();
export function onOverlayChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function setOverlay(v: boolean) {
  listeners.forEach(fn => fn(v));
}

/** Chạy một yêu cầu quyền, hiện lớp phủ tím + mũi tên trong lúc hộp thoại hệ thống mở. */
export async function requestWithOverlay<T>(fn: () => Promise<T>): Promise<T> {
  setOverlay(true);
  try {
    return await fn();
  } finally {
    setOverlay(false);
  }
}

async function requestOne(key: PermissionKey): Promise<PermissionStatus> {
  if (Platform.OS === 'android') {
    const r = await PermissionsAndroid.request(ANDROID_PERMISSION[key] as any);
    return r === PermissionsAndroid.RESULTS.GRANTED ? 'granted' : 'denied';
  }
  return await LocalStorageIosModule.requestMicrophone();
}

/** Xin lần lượt từng quyền (không chồng hộp thoại), mỗi quyền có lớp phủ. Lỗi một quyền không chặn quyền sau. */
export async function requestAll(items: PermissionItem[], onEach?: (key: PermissionKey, s: PermissionStatus) => void) {
  for (const it of items) {
    let s: PermissionStatus = 'denied';
    try {
      s = await requestWithOverlay(() => requestOne(it.key));
    } catch (e) {
      // bỏ qua, xin quyền tiếp theo
    }
    onEach?.(it.key, s);
  }
}
