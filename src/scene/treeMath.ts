import * as THREE from 'three';

// ---------- Hình dạng cây: một hình nón hạt (như cây hạt kinh điển) ----------
/** đáy tán lá (thân cây lộ ra bên dưới) */
export const TREE_Y0 = 1.15;
/** chiều cao tán lá */
export const TREE_H = 10.2;
/** bán kính đáy tán lá */
export const TREE_R = 4.7;
export const TREE_TOP = TREE_Y0 + TREE_H;
export const STAR_Y = TREE_TOP + 0.45;

/** Bán kính ngoài của tán lá tại độ cao y. */
export function envelope(y: number): number {
  const t = (y - TREE_Y0) / TREE_H;
  return t < 0 || t > 1 ? 0 : TREE_R * (1 - t);
}
export const radiusAt = (t: number) => envelope(TREE_Y0 + t * TREE_H);

/**
 * Chọn độ cao tương đối t ∈ [0,1] sao cho các điểm phân bố ĐỀU theo diện tích mặt nón
 * (mặt nón ở tầng t có chu vi ∝ 1−t). Nhờ vậy ngọn cây không dày đặc, chói hơn gốc.
 */
export const areaT = (u: number) => 1 - Math.sqrt(1 - u);

/** Điểm thứ i trong n điểm rải đều trên mặt nón (xoắn Fibonacci), lệch ra ngoài thêm `out`. */
export function conePoint(i: number, n: number, out: number, offset = 0, v = new THREE.Vector3()) {
  const t = areaT((i + 0.5) / n) * 0.96;
  const th = i * 2.39996323 + offset;
  const y = TREE_Y0 + t * TREE_H;
  const r = envelope(y) + out;
  return v.set(Math.cos(th) * r, y, Math.sin(th) * r);
}

// ---------- Tiện ích ----------
/** Bộ sinh số ngẫu nhiên có seed để cảnh giống nhau mỗi lần tải. */
export function rng(seed = 2512) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Vị trí khi "tung": phân bố trong khối cầu dẹt quanh cây. */
export function scatterPoint(rand: () => number, radius = 15, out = new THREE.Vector3()) {
  const th = rand() * Math.PI * 2;
  const ph = Math.acos(2 * rand() - 1);
  const r = radius * Math.cbrt(rand()) * 0.9 + 2;
  return out.set(Math.sin(ph) * Math.cos(th) * r, 6 + Math.cos(ph) * r * 0.55, Math.sin(ph) * Math.sin(th) * r);
}

/** Hệ số tung riêng cho từng phần tử (bay lệch nhịp cho tự nhiên). */
export const staggered = (scatter: number, r: number) => {
  const x = Math.min(1, Math.max(0, scatter * 1.35 - r * 0.35));
  return x * x * (3 - 2 * x);
};

export const smooth01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
