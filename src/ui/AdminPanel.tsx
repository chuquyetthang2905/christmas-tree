import { useRef, useState } from 'react';
import { api, errorText, photoUrl, uploadPhoto, type Photo } from '../api';
import { prepareImage } from '../imagePrep';

interface Job {
  key: string;
  name: string;
  progress: number;
  state: 'wait' | 'prep' | 'up' | 'done' | 'error';
  error?: string;
}

interface Props {
  photos: Photo[];
  maxPhotos: number;
  onAdded: (p: Photo) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
}

export function AdminPanel({ photos, maxPhotos, onAdded, onDeleted, onClose }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState('');

  const patch = (key: string, p: Partial<Job>) => setJobs((js) => js.map((j) => (j.key === key ? { ...j, ...p } : j)));

  async function handleFiles(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list).slice(0, Math.max(0, maxPhotos - photos.length));
    if (!files.length) return setErr('Đã đạt số ảnh tối đa.');
    const newJobs: Job[] = files.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, progress: 0, state: 'wait' }));
    setJobs((js) => [...newJobs, ...js].slice(0, 30));
    setRunning(true);
    setErr('');
    // tuần tự từng ảnh: nhẹ cho điện thoại và máy chủ
    for (let i = 0; i < files.length; i++) {
      const job = newJobs[i];
      try {
        patch(job.key, { state: 'prep' });
        const { blob, name } = await prepareImage(files[i]);
        patch(job.key, { state: 'up' });
        const photo = await uploadPhoto(blob, name, message, (p) => patch(job.key, { progress: p }));
        patch(job.key, { state: 'done', progress: 1 });
        onAdded(photo);
      } catch (e) {
        patch(job.key, { state: 'error', error: e instanceof Error && e.message === 'too_large' ? 'Ảnh quá lớn.' : errorText(e) });
      }
    }
    setRunning(false);
    if (input.current) input.current.value = '';
  }

  async function del(id: string) {
    if (!confirm('Xoá ảnh này?')) return;
    try {
      await api.deletePhoto(id);
      onDeleted(id);
    } catch (e) {
      setErr(errorText(e));
    }
  }

  const label: Record<Job['state'], string> = { wait: 'Chờ', prep: 'Đang nén…', up: 'Đang tải', done: 'Xong ✓', error: 'Lỗi' };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label="Quản lý ảnh" onClick={onClose}>
      <div className="card panel" onClick={(e) => e.stopPropagation()}>
        <button className="close" onClick={onClose} aria-label="Đóng">
          ×
        </button>
        <h2>Ảnh trên cây</h2>
        <p className="muted small">
          {photos.length}/{maxPhotos} ảnh · JPEG, PNG, WebP, HEIC · ảnh được nén, xoay đúng chiều và xoá EXIF/GPS
        </p>
        <input
          className="msg"
          value={message}
          maxLength={300}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Lời nhắn kèm ảnh (tuỳ chọn)"
        />
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
          multiple
          hidden
          onChange={(e) => handleFiles(e.target.files)}
        />
        <button className="btn primary wide" disabled={running} onClick={() => input.current?.click()}>
          {running ? 'Đang tải ảnh…' : '＋ Chọn ảnh'}
        </button>
        {err && <p className="error">{err}</p>}
        {jobs.length > 0 && (
          <ul className="jobs">
            {jobs.map((j) => (
              <li key={j.key} className={j.state}>
                <span className="name">{j.name}</span>
                <span>{j.state === 'up' ? `${Math.round(j.progress * 100)}%` : j.state === 'error' ? j.error : label[j.state]}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="grid">
          {[...photos].reverse().map((p) => (
            <div key={p.id} className="thumb">
              <img src={photoUrl(p.id, 'thumb')} alt="" loading="lazy" />
              <button onClick={() => del(p.id)} aria-label="Xoá ảnh">
                🗑
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
