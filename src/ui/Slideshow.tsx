import { useEffect, useState } from 'react';
import { photoUrl, type Photo } from '../api';
import { useSwipe } from './useSwipe';

interface Props {
  photos: Photo[];
  index: number;
  onStep: (d: number) => void;
  onClose: () => void;
}

/** Trình chiếu toàn màn hình: chuyển mờ dần, hiệu ứng Ken Burns, tự chạy, vuốt để đổi ảnh. */
export function Slideshow({ photos, index, onStep, onClose }: Props) {
  const [playing, setPlaying] = useState(true);
  const [prev, setPrev] = useState<number | null>(null);
  const photo = photos[index];

  useEffect(() => {
    if (!playing || photos.length < 2) return;
    const id = window.setTimeout(() => onStep(1), 5000);
    return () => window.clearTimeout(id);
  }, [playing, index, photos.length, onStep]);

  // giữ ảnh cũ trong lúc ảnh mới mờ dần vào
  const [shown, setShown] = useState(index);
  useEffect(() => {
    if (index === shown) return;
    setPrev(shown);
    setShown(index);
    const id = window.setTimeout(() => setPrev(null), 1200);
    return () => window.clearTimeout(id);
  }, [index, shown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onStep(1);
      else if (e.key === 'ArrowLeft') onStep(-1);
      else if (e.key === ' ') setPlaying((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStep, onClose]);

  const swipe = useSwipe((d) => (d === 'left' ? onStep(1) : d === 'right' ? onStep(-1) : d === 'down' ? onClose() : undefined));

  if (!photo) return null;
  return (
    <div className="slideshow" role="dialog" aria-modal="true" aria-label="Trình chiếu ảnh" {...swipe}>
      {prev !== null && photos[prev] && (
        <img key={`p${photos[prev].id}`} className="slide out" src={photoUrl(photos[prev].id, 'full')} alt="" draggable={false} />
      )}
      <img key={photo.id} className={`slide in kb${index % 3}`} src={photoUrl(photo.id, 'full')} alt="" draggable={false} />
      {photo.message && <p className="script slide-caption">{photo.message}</p>}
      <div className="slide-bar">
        <button className="btn icon" onClick={() => onStep(-1)} aria-label="Ảnh trước">‹</button>
        <button className="btn icon" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Tạm dừng' : 'Chạy tiếp'}>
          {playing ? '⏸' : '▶'}
        </button>
        <span className="chip">{index + 1} / {photos.length}</span>
        <button className="btn icon" onClick={() => onStep(1)} aria-label="Ảnh sau">›</button>
        <button className="btn icon" onClick={onClose} aria-label="Thoát trình chiếu">✕</button>
      </div>
    </div>
  );
}
