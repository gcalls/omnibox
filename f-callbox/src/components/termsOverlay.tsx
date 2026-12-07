import React, { useEffect } from 'react';

// Điều khoản & chính sách mở như một lớp phủ trong callbox (SPA): không mở tab mới, không tải lại ứng dụng.
// Trang /terms (tĩnh) có nút ← gửi postMessage {type:'CLOSE_TERMS'} để đóng lớp phủ.
const TERMS_URL = process.env.REACT_APP_TERMS_URL || '/terms';

type Props = { open: boolean; onClose: () => void };

export default function TermsOverlay({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onMessage = (e: MessageEvent) => {
      if (e?.data?.type === 'CLOSE_TERMS') onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50" style={{ background: 'var(--background)' }}>
      <iframe title="Terms & Policies" src={TERMS_URL} className="w-full h-full border-0" />
    </div>
  );
}
