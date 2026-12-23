import { useSyncExternalStore } from 'react';
import { FRAME_STYLES, gallerySnapshot, PHOTO_MODES, setFrameStyle, setPhotoMode, stepPhoto, subscribeGallery } from '../motion';

export function useGallery() {
  return useSyncExternalStore(subscribeGallery, gallerySnapshot);
}

/** Bảng chọn kiểu khung ảnh và kiểu trưng bày. */
export function PhotoMenu({ onClose }: { onClose: () => void }) {
  const g = useGallery();
  return (
    <div className="photo-menu card" role="dialog" aria-label="Khung & trưng bày ảnh">
      <p className="menu-title">Khung ảnh</p>
      <div className="menu-grid">
        {FRAME_STYLES.map((f, i) => (
          <button key={f.label} className={`btn chip-btn ${g.frameStyle === i ? 'on' : ''}`} onClick={() => setFrameStyle(i)} aria-pressed={g.frameStyle === i}>
            <span>{f.icon}</span> {f.label}
          </button>
        ))}
      </div>
      <p className="menu-title">Trưng bày</p>
      <div className="menu-grid">
        {PHOTO_MODES.map((m) => (
          <button
            key={m.id}
            className={`btn chip-btn ${g.mode === m.id ? 'on' : ''}`}
            onClick={() => {
              setPhotoMode(m.id);
              onClose(); // đóng bảng để nhìn thấy cảnh
            }}
            aria-pressed={g.mode === m.id}
          >
            <span>{m.icon}</span> {m.label}
          </button>
        ))}
      </div>
      {g.mode !== 'tree' && g.count > 1 && (
        <div className="row">
          <button className="btn" onClick={() => stepPhoto(-1)} aria-label="Ảnh trước">‹ Trước</button>
          <button className="btn" onClick={() => stepPhoto(1)} aria-label="Ảnh sau">Sau ›</button>
        </div>
      )}
      <button className="close" onClick={onClose} aria-label="Đóng">×</button>
    </div>
  );
}
