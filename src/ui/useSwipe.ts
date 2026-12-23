import { useRef } from 'react';

export type SwipeDir = 'left' | 'right' | 'up' | 'down';

/** Nhận diện vuốt bằng chuột/cảm ứng (Pointer Events). */
export function useSwipe(onSwipe: (d: SwipeDir) => void, min = 50) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest('textarea, button, input')) return;
      start.current = { x: e.clientX, y: e.clientY, t: performance.now() };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s || performance.now() - s.t > 800) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return;
      if (Math.abs(dx) > Math.abs(dy)) onSwipe(dx < 0 ? 'left' : 'right');
      else onSwipe(dy < 0 ? 'up' : 'down');
    },
    onPointerCancel: () => {
      start.current = null;
    },
  };
}
