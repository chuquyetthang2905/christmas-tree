import { useState, type FormEvent } from 'react';
import { api, ApiError, errorText, type Role } from '../api';

export function Login({ onDone }: { onDone: (role: Role) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setErr('');
    try {
      const { role } = await api.login(code);
      onDone(role);
    } catch (ex) {
      let msg = errorText(ex);
      if (ex instanceof ApiError) {
        const rem = ex.data.remaining as number | undefined;
        const after = ex.data.retryAfter as number | undefined;
        if (ex.code === 'locked' && after) msg = `Thử sai quá nhiều lần. Thử lại sau ${Math.ceil(after / 60)} phút.`;
        else if (typeof rem === 'number' && rem > 0) msg += ` Còn ${rem} lần thử.`;
        else if (rem === 0) msg = 'Đã hết lượt thử, đợi 15 phút nhé.';
      }
      setErr(msg);
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen center">
      <form className="card login" onSubmit={submit}>
        <div className="emoji" aria-hidden>
          🎄
        </div>
        <h1 className="script">Có một món quà…</h1>
        <p className="muted">Nhập mã bí mật để mở nhé</p>
        <input
          type="password"
          inputMode="text"
          autoComplete="current-password"
          autoFocus
          maxLength={200}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Mã bí mật"
          aria-label="Mã bí mật"
        />
        <button className="btn primary" disabled={busy || !code.trim()}>
          {busy ? 'Đang kiểm tra…' : 'Vào xem'}
        </button>
        {err && (
          <p className="error" role="alert">
            {err}
          </p>
        )}
      </form>
    </div>
  );
}
