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
  /** 0 = đêm, 1 = ngày (tiến tuyến tính, dùng dayAmount() để có đường cong mượt) */
  day: 0,
  dayTarget: 0,
  /** số lần yêu cầu ông già Noel thả quà (tăng dần) */
  giftRequests: 0,
  /** xoay/zoom camera bằng cử chỉ: cộng dồn, Director đọc rồi đặt về 0 */
  orbitX: 0,
  orbitY: 0,
  zoom: 1,
};

export function setScatter(on: boolean) {
  if (!on && motion.scatterTarget === 1) motion.celebrate = Math.max(motion.celebrate, 2.5);
  motion.scatterTarget = on ? 1 : 0;
}

export function startGrow() {
  motion.growing = true;
  motion.celebrate = 6;
}

export function setDay(isDay: boolean) {
  motion.dayTarget = isDay ? 1 : 0;
}

export function dropGift() {
  motion.giftRequests++;
}

/** Mức "ban ngày" đã làm mượt 0..1 (chuyển trong 2 giây). */
export function dayAmount() {
  const t = motion.day;
  return t * t * (3 - 2 * t);
}

/** Mức "ban đêm" 0..1: dùng cho đèn, cửa sổ, bloom. */
export const nightAmount = () => 1 - dayAmount();

// ---------- Khung ảnh & kiểu trưng bày ----------
export const FRAME_STYLES = [
  { icon: '📷', label: 'Polaroid' },
  { icon: '🪵', label: 'Khung gỗ' },
  { icon: '👑', label: 'Vàng cổ điển' },
  { icon: '🔮', label: 'Quả cầu tuyết' },
  { icon: '🎀', label: 'Hộp quà' },
  { icon: '🔴', label: 'Quả châu' },
  { icon: '🎨', label: 'Trộn lẫn' },
] as const;
export const MIXED_STYLE = FRAME_STYLES.length - 1;

export const PHOTO_MODES = [
  { id: 'tree', icon: '🎄', label: 'Treo trên cây' },
  { id: 'carousel', icon: '🎠', label: 'Băng chuyền' },
  { id: 'spiral', icon: '🌀', label: 'Xoắn ốc' },
  { id: 'album', icon: '📖', label: 'Lật album' },
  { id: 'heart', icon: '💖', label: 'Hình trái tim' },
  { id: 'slideshow', icon: '🖥️', label: 'Trình chiếu' },
] as const;
export type PhotoMode = (typeof PHOTO_MODES)[number]['id'];

export const gallery = {
  frameStyle: MIXED_STYLE as number,
  mode: 'tree' as PhotoMode,
  /** ảnh đang được chọn/đưa ra trước (băng chuyền, album, xoắn ốc) */
  cursor: 0,
  count: 0,
};

const listeners = new Set<() => void>();
let snapshot = { ...gallery };
const emit = () => {
  snapshot = { ...gallery };
  listeners.forEach((l) => l());
};
export const subscribeGallery = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const gallerySnapshot = () => snapshot;

export function setFrameStyle(i: number) {
  gallery.frameStyle = ((i % FRAME_STYLES.length) + FRAME_STYLES.length) % FRAME_STYLES.length;
  emit();
}
export const cycleFrameStyle = () => setFrameStyle(gallery.frameStyle + 1);

export function setPhotoMode(m: PhotoMode) {
  gallery.mode = m;
  emit();
}

/** Chuyển ảnh trước/sau (vuốt, phím mũi tên, cử chỉ). */
export function stepPhoto(d: number) {
  const n = Math.max(gallery.count, 1);
  gallery.cursor = (((gallery.cursor + d) % n) + n) % n;
  emit();
}

export function setPhotoCount(n: number) {
  gallery.count = n;
  if (gallery.cursor >= n) gallery.cursor = Math.max(0, n - 1);
  emit();
}

export function setCursor(i: number) {
  gallery.cursor = Math.max(0, Math.min(i, Math.max(gallery.count - 1, 0)));
  emit();
}
