import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { api, errorText, photoUrl, type Photo } from '../api';
import { useSwipe } from './useSwipe';
import { useGallery } from './PhotoMenu';
import { MIXED_STYLE } from '../motion';

const THEMES = ['polaroid', 'wood', 'gold', 'globe', 'gift', 'bauble'];
const SPRINKLES = ['❄', '✦', '♥', '❄', '✦', '♥', '❄'];

/** Nơ ruy băng vẽ bằng SVG (không cần ảnh ngoài). */
function Bow() {
  return (
    <svg className="bow" viewBox="0 0 120 80" aria-hidden="true">
      <path className="tail" d="M56 44 L38 78 L48 74 L52 80 L60 48 Z" />
      <path className="tail" d="M64 44 L82 78 L72 74 L68 80 L60 48 Z" />
      <path className="loop" d="M58 38 C40 8 8 10 10 30 C12 50 40 50 58 42 Z" />
      <path className="loop" d="M62 38 C80 8 112 10 110 30 C108 50 80 50 62 42 Z" />
      <path className="shine" d="M22 24 C28 18 38 18 44 24" />
      <path className="shine" d="M98 24 C92 18 82 18 76 24" />
      <rect className="knot" x="50" y="30" width="20" height="18" rx="7" />
    </svg>
  );
}

/** Cành nhựa ruồi: 2 lá + 3 quả mọng. */
function Holly() {
  return (
    <svg className="holly" viewBox="0 0 80 60" aria-hidden="true">
      <path className="leaf" d="M38 34 C30 22 20 26 14 14 C10 22 4 22 2 28 C10 30 8 38 14 42 C22 36 30 40 38 34 Z" />
      <path className="leaf" d="M42 34 C50 22 60 26 66 14 C70 22 76 22 78 28 C70 30 72 38 66 42 C58 36 50 40 42 34 Z" />
      <circle className="berry" cx="34" cy="38" r="7" />
      <circle className="berry" cx="46" cy="38" r="7" />
      <circle className="berry" cx="40" cy="28" r="7" />
      <circle className="gloss" cx="38" cy="25" r="2" />
    </svg>
  );
}

interface Props {
  photos: Photo[];
  index: number;
  /** toạ độ điểm bấm trên màn hình: ảnh phóng to ra từ đó */
  origin: { x: number; y: number };
  isAdmin: boolean;
  onIndex: (i: number) => void;
  onClose: () => void;
  onUpdated: (p: Photo) => void;
  onDeleted: (id: string) => void;
}

export function PhotoModal({ photos, index, origin, isAdmin, onIndex, onClose, onUpdated, onDeleted }: Props) {
  const photo = photos[index];
  const [msg, setMsg] = useState(photo?.message ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [dir, setDir] = useState(0);
  const [closing, setClosing] = useState(false);
  const n = photos.length;
  const g = useGallery();
  const theme = THEMES[(g.frameStyle === MIXED_STYLE ? index % 6 : g.frameStyle) % 6] ?? 'polaroid';
  const go = (d: number) => {
    if (n < 2) return;
    setDir(d);
    onIndex((index + d + n) % n);
  };
  const close = () => {
    setClosing(true);
    window.setTimeout(onClose, 220);
  };
  const closeRef = useRef(close);
  const goRef = useRef(go);
  closeRef.current = close;
  goRef.current = go;

  useEffect(() => {
    setMsg(photo?.message ?? '');
    setLoaded(false);
    setErr('');
  }, [photo?.id, photo?.message]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') closeRef.current();
      else if (e.key === 'ArrowRight') goRef.current(1);
      else if (e.key === 'ArrowLeft') goRef.current(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const swipe = useSwipe((d) => go(d === 'left' ? 1 : d === 'right' ? -1 : 0));

  if (!photo) return null;

  async function save() {
    setBusy(true);
    setErr('');
    try {
      onUpdated(await api.updatePhoto(photo.id, msg));
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm('Xoá ảnh này khỏi cây?')) return;
    setBusy(true);
    try {
      await api.deletePhoto(photo.id);
      onDeleted(photo.id);
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  }

  const style = { '--ox': `${origin.x}px`, '--oy': `${origin.y}px` } as CSSProperties;

  return (
    <div className={`modal lightbox ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-label="Ảnh" onClick={close} style={style}>
      <figure className={`polaroid-big cute theme-${theme} zoom-in`} onClick={(e) => e.stopPropagation()} {...swipe}>
        <Bow />
        {SPRINKLES.map((c, i) => (
          <span key={i} className={`sprinkle s${i}`} aria-hidden="true">{c}</span>
        ))}
        <div className={`photo-box ${loaded ? 'loaded' : ''}`}>
          <img key={`bg-${photo.id}`} className="backdrop" src={photoUrl(photo.id, 'full')} alt="" draggable={false} />
          <img
            key={photo.id}
            className={dir > 0 ? 'from-right' : dir < 0 ? 'from-left' : ''}
            src={photoUrl(photo.id, 'full')}
            alt=""
            onLoad={() => setLoaded(true)}
            draggable={false}
          />
          <Holly />
        </div>
        {n > 1 &&
          (n <= 12 ? (
            <div className="dots" role="tablist" aria-label={`Ảnh ${index + 1} / ${n}`}>
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  className={i === index ? 'on' : ''}
                  aria-label={`Ảnh ${i + 1}`}
                  onClick={() => i !== index && go(i - index)}
                />
              ))}
            </div>
          ) : (
            <p className="counter">{index + 1} / {n}</p>
          ))}
        {isAdmin ? (
          <div className="edit">
            <textarea value={msg} maxLength={300} onChange={(e) => setMsg(e.target.value)} placeholder="Lời nhắn cho ảnh này…" rows={2} />
            <div className="row">
              <button className="btn primary" onClick={save} disabled={busy || msg === photo.message}>
                Lưu lời nhắn
              </button>
              <button className="btn danger" onClick={remove} disabled={busy}>
                Xoá ảnh
              </button>
            </div>
          </div>
        ) : (
          photo.message && <figcaption className="script caption">{photo.message}</figcaption>
        )}
        {err && <p className="error">{err}</p>}
        <button className="close" onClick={close} aria-label="Đóng">
          ×
        </button>
      </figure>
      {n > 1 && (
        <>
          <button className="nav prev" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Ảnh trước">‹</button>
          <button className="nav next" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Ảnh sau">›</button>
        </>
      )}
    </div>
  );
}
