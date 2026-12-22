import { useEffect, useRef, useState } from 'react';
import { motion, setScatter } from '../motion';

/** Bật camera theo yêu cầu, tắt hẳn (dừng mọi track) khi đóng. */
export function GesturePanel({ onClose }: { onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState('Đang khởi động…');
  const [error, setError] = useState('');
  const [gesture, setGesture] = useState('');

  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { startGestures } = await import('../gesture/gestures');
        if (cancelled || !video.current) return;
        stop = await startGestures(video.current, {
          onStatus: setStatus,
          onGesture: (g) => {
            if (g === 'open') {
              setScatter(true);
              setGesture('🖐 Tung!');
            } else if (g === 'fist') {
              setScatter(false);
              setGesture('✊ Ghép!');
            } else if (g === 'victory') {
              motion.celebrate = Math.max(motion.celebrate, 3);
              setGesture('✌️ Pháo hoa!');
            }
          },
          onMove: (x) => {
            // tay lệch khỏi giữa khung hình => xoay cây
            motion.spin = x === null ? 0 : Math.abs(x - 0.5) > 0.12 ? (x - 0.5) * -2.4 : 0;
          },
        });
        if (cancelled) stop();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Lỗi camera');
      }
    })();
    return () => {
      cancelled = true;
      motion.spin = 0;
      stop?.();
    };
  }, []);

  return (
    <div className="gesture card">
      <video ref={video} playsInline muted aria-label="Camera xem trước" />
      <div className="gesture-info">
        <strong>{error ? '⚠️ ' + error : gesture || status}</strong>
        <span className="muted small">🔒 Xử lý trên máy bạn, không gửi hình đi đâu.</span>
      </div>
      <button className="close" onClick={onClose} aria-label="Tắt camera">
        ×
      </button>
    </div>
  );
}
