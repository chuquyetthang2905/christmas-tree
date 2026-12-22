export function Intro({ name, ready, onOpen }: { name: string; ready: boolean; onOpen: () => void }) {
  return (
    <div className="screen center intro">
      <div className="intro-inner">
        <p className="muted small">Giáng Sinh 2026</p>
        <h1 className="script big">Gửi {name}</h1>
        <p className="muted">Một món quà nhỏ đang chờ được mở…</p>
        <button className="btn gift" onClick={onOpen} disabled={!ready} autoFocus>
          <span aria-hidden>🎁</span> {ready ? 'Mở quà' : 'Đang chuẩn bị…'}
        </button>
      </div>
    </div>
  );
}

export function WishCard({ name, from, wish, onClose }: { name: string; from: string; wish: string; onClose: () => void }) {
  return (
    <div className="wish-wrap" role="dialog" aria-label="Lời chúc" onClick={onClose}>
      <div className="card wish" onClick={(e) => e.stopPropagation()}>
        <h2 className="script">Gửi {name} ❤</h2>
        <p className="wish-text">{wish}</p>
        {from && <p className="script sign">— {from}</p>}
        <button className="btn" onClick={onClose}>
          Xem cây thông ✨
        </button>
      </div>
    </div>
  );
}
