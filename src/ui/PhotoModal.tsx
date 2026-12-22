import { useEffect, useState } from 'react';
import { api, errorText, photoUrl, type Photo } from '../api';

interface Props {
  photo: Photo;
  isAdmin: boolean;
  onClose: () => void;
  onUpdated: (p: Photo) => void;
  onDeleted: (id: string) => void;
}

export function PhotoModal({ photo, isAdmin, onClose, onUpdated, onDeleted }: Props) {
  const [msg, setMsg] = useState(photo.message);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Ảnh" onClick={onClose}>
      <figure className="polaroid-big" onClick={(e) => e.stopPropagation()}>
        <div className={`photo-box ${loaded ? 'loaded' : ''}`}>
          <img src={photoUrl(photo.id, 'full')} alt="" onLoad={() => setLoaded(true)} draggable={false} />
        </div>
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
        <button className="close" onClick={onClose} aria-label="Đóng">
          ×
        </button>
      </figure>
    </div>
  );
}
