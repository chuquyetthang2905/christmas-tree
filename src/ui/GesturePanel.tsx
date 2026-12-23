import { useEffect, useRef, useState } from 'react';
import { cycleFrameStyle, dropGift, FRAME_STYLES, gallery, motion, setPhotoMode, setScatter, stepPhoto } from '../motion';
import { GestureInterpreter, type Action, type Pose } from '../gesture/interpret';

interface Props {
  onClose: () => void;
  /** 🤏 mở ảnh đang chọn */
  onOpenPhoto: () => void;
  /** ✊ đóng ảnh đang mở */
  onClosePhoto: () => void;
  /** vuốt lên/xuống: ngày/đêm */
  onDay: (isDay: boolean) => void;
  onScatter: (on: boolean) => void;
}

const POSE_UI: Record<Pose, { icon: string; label: string }> = {
  none: { icon: '…', label: 'Đưa tay vào khung hình' },
  other: { icon: '🤚', label: 'Đang nhìn tay…' },
  palm: { icon: '🖐️', label: 'Di chuyển để xoay cảnh' },
  fist: { icon: '✊', label: 'Ghép cây' },
  victory: { icon: '✌️', label: 'Đổi khung ảnh' },
  thumbup: { icon: '👍', label: 'Thả quà' },
  point: { icon: '☝️', label: 'Tung' },
  pinch: { icon: '🤏', label: 'Mở ảnh' },
  zoom: { icon: '🙌', label: 'Phóng to / thu nhỏ' },
};

export const GESTURE_HELP: [string, string][] = [
  ['🤏', 'Chụm ngón cái + trỏ: mở ảnh đang chọn'],
  ['👈👉', 'Vuốt trái/phải: đổi ảnh'],
  ['👆👇', 'Vuốt lên/xuống: ngày / đêm'],
  ['🖐️', 'Xoè tay + di chuyển chậm: xoay cảnh'],
  ['🙌', 'Hai tay ra xa / lại gần: phóng to / thu nhỏ'],
  ['✌️', 'Chữ V: đổi kiểu khung ảnh'],
  ['✊', 'Nắm tay: ghép cây, đưa ảnh về cây, đóng ảnh'],
  ['👍', 'Ngón cái: ông già Noel thả quà + pháo hoa'],
  ['☝️', 'Chỉ lên: tung cây'],
];

const SWIPE_ICON = { left: '👈', right: '👉', up: '☀️', down: '🌙' } as const;

/** Bật camera theo yêu cầu, tắt hẳn (dừng mọi track) khi đóng. */
export function GesturePanel({ onClose, onOpenPhoto, onClosePhoto, onDay, onScatter }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState('Đang khởi động…');
  const [error, setError] = useState('');
  const [pose, setPose] = useState<Pose>('none');
  const [progress, setProgress] = useState(0);
  const [flash, setFlash] = useState<{ icon: string; label: string } | null>(null);
  const [help, setHelp] = useState(() => !localStorage.getItem('xmas-gesture-help-seen'));
  const [fps, setFps] = useState(0);
  // Ẩn khung xem trước: camera + nhận diện vẫn chạy, chỉ thu gọn video cho đỡ chiếm màn hình
  const [mini, setMini] = useState(() => localStorage.getItem('xmas-cam-mini') === '1');
  const toggleMini = () =>
    setMini((v) => {
      localStorage.setItem('xmas-cam-mini', v ? '0' : '1');
      return !v;
    });
  const cb = useRef({ onOpenPhoto, onClosePhoto, onDay, onScatter });
  cb.current = { onOpenPhoto, onClosePhoto, onDay, onScatter };

  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    let flashTimer = 0;
    const it = new GestureInterpreter();
    let shownPose: Pose = 'none';
    let shownProg = -1;
    let frames = 0;
    let fpsT = performance.now();

    const show = (icon: string, label: string) => {
      setFlash({ icon, label });
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => setFlash(null), 1100);
    };
    const run = (a: Action) => {
      const c = cb.current;
      switch (a.type) {
        case 'pinch':
          c.onOpenPhoto();
          return show('🤏', 'Mở ảnh');
        case 'victory': {
          cycleFrameStyle();
          const f = FRAME_STYLES[gallery.frameStyle];
          return show(f.icon, f.label);
        }
        case 'thumbup':
          dropGift();
          motion.celebrate = Math.max(motion.celebrate, 3);
          return show('👍', 'Thả quà!');
        case 'point':
          c.onScatter(true);
          setScatter(true);
          return show('☝️', 'Tung!');
        case 'fist':
          c.onScatter(false);
          setScatter(false);
          setPhotoMode('tree');
          c.onClosePhoto();
          return show('✊', 'Ghép cây');
        case 'swipe':
          if (a.dir === 'left') stepPhoto(1);
          else if (a.dir === 'right') stepPhoto(-1);
          else c.onDay(a.dir === 'up');
          return show(SWIPE_ICON[a.dir], a.dir === 'left' ? 'Ảnh sau' : a.dir === 'right' ? 'Ảnh trước' : a.dir === 'up' ? 'Ban ngày' : 'Ban đêm');
      }
    };

    (async () => {
      try {
        const { startGestures } = await import('../gesture/gestures');
        if (cancelled || !video.current) return;
        stop = await startGestures(video.current, {
          onStatus: setStatus,
          onHands: (hands, t) => {
            const o = it.update(hands, t);
            o.actions.forEach(run);
            if (o.rotate[0] || o.rotate[1]) {
              motion.orbitX += o.rotate[0];
              motion.orbitY += o.rotate[1];
            }
            if (o.zoom !== 1) motion.zoom *= o.zoom;
            // chỉ cập nhật React khi thay đổi đáng kể (tránh render 20 lần/giây)
            if (o.pose !== shownPose) setPose((shownPose = o.pose));
            const p = Math.round(o.progress * 10) / 10;
            if (p !== shownProg) setProgress((shownProg = p));
            frames++;
            const now = performance.now();
            if (now - fpsT > 1000) {
              setFps(Math.round((frames * 1000) / (now - fpsT)));
              frames = 0;
              fpsT = now;
            }
          },
        });
        if (cancelled) stop();
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Lỗi camera');
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(flashTimer);
      motion.spin = 0;
      stop?.();
    };
  }, []);

  const closeHelp = () => {
    setHelp(false);
    localStorage.setItem('xmas-gesture-help-seen', '1');
  };
  const ui = flash ?? POSE_UI[pose];
  const holding = !flash && ['pinch', 'victory', 'thumbup', 'point', 'fist'].includes(pose);

  return (
    <>
      <div className={`gesture card ${mini ? 'mini' : ''}`}>
        <video ref={video} playsInline muted aria-label="Camera xem trước" aria-hidden={mini} />
        {mini && <span className="rec" title="Camera đang bật" aria-label="Camera đang bật" />}
        <div className={`gesture-badge ${flash ? 'fired' : ''}`} aria-live="polite">
          <span className="ring" style={{ ['--p' as string]: holding ? progress : flash ? 1 : 0 }}>
            <span className="g-icon">{ui.icon}</span>
          </span>
          <span className="g-label">{error ? '⚠️ ' + error : pose === 'none' && !flash ? status : ui.label}</span>
        </div>
        <div className="gesture-info">
          <button className="link small cam-toggle" onClick={toggleMini} aria-pressed={mini}>
            {mini ? '📷 Hiện camera' : '🙈 Ẩn camera'}
          </button>
          <span className="muted small">🔒 Xử lý trên máy bạn, không gửi hình đi đâu.{fps ? ` · ${fps} lần/giây` : ''}</span>
          <button className="link small" onClick={() => setHelp((v) => !v)}>
            {help ? 'Ẩn hướng dẫn' : '❔ Hướng dẫn cử chỉ'}
          </button>
        </div>
        <button className="close" onClick={onClose} aria-label="Tắt camera">
          ×
        </button>
      </div>
      {help && (
        <div className="gesture-help card" role="dialog" aria-label="Hướng dẫn cử chỉ">
          <strong>Cử chỉ tay</strong>
          <span className="muted small">Giữ yên ~0,3 giây để kích hoạt. Không có camera? Dùng chuột / chạm như bình thường.</span>
          <ul>
            {GESTURE_HELP.map(([i, t]) => (
              <li key={t}>
                <span className="h-icon">{i}</span>
                {t}
              </li>
            ))}
          </ul>
          <button className="btn wide" onClick={closeHelp}>
            Đã hiểu
          </button>
        </div>
      )}
    </>
  );
}
