/**
 * Trạng thái hoạt cảnh dùng chung, đọc/ghi mỗi frame trong useFrame
 * (không qua React state để tránh render lại).
 */
export const motion = {
  /** 0 → 1: cây mọc từ gốc lên ngọn */
  grow: 0,
  growing: false,
  /** 0 = cây đã ghép, 1 = đã tung */
  scatter: 0,
  scatterTarget: 0,
  /** số giây còn lại của màn pháo hoa dồn dập */
  celebrate: 0,
  /** tốc độ xoay do cử chỉ tay (rad/s) */
  spin: 0,
};

export function setScatter(on: boolean) {
  if (!on && motion.scatterTarget === 1) motion.celebrate = Math.max(motion.celebrate, 2.5);
  motion.scatterTarget = on ? 1 : 0;
}

export function startGrow() {
  motion.growing = true;
  motion.celebrate = 6;
}
