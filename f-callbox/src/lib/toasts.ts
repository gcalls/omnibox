import { gdebug } from './gdebug';

// Callbox không hiển thị toast (theo yêu cầu): giữ API useToasts() để không phải sửa từng chỗ gọi,
// nội dung chỉ ghi ra console (gdebug). Thông báo hệ thống của trình duyệt (Notification) vẫn giữ.
const muted = {
  addToast: (content: any, options?: any) => gdebug(2, '[toast muted]', options?.appearance || '', content),
  removeToast: (_id?: any) => {},
  removeAllToasts: () => {},
  updateToast: (_id?: any, _opts?: any) => {},
  toastStack: [] as any[],
};

export function useToasts() {
  return muted;
}
