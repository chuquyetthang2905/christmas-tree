/** Màn hình loading có thanh tiến trình, mờ dần khi cảnh đã sẵn sàng. */
export function Loading({ progress, label, done }: { progress: number; label: string; done: boolean }) {
  return (
    <div className={`screen center loading ${done ? 'done' : ''}`} aria-busy={!done} aria-live="polite">
      <div className="loading-inner">
        <div className="loading-tree" aria-hidden>
          🎄
        </div>
        <div className="bar">
          <div className="bar-fill" style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, progress))})` }} />
        </div>
        <p className="muted small">{label}</p>
      </div>
    </div>
  );
}
