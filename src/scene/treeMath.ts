import * as THREE from 'three';

export const TREE_H = 10;
export const TREE_R = 4.2;
export const TREE_Y0 = 0.7; // chân tán lá (thân cây ở dưới)
export const STAR_Y = TREE_Y0 + TREE_H + 0.45;

export const radiusAt = (t: number) => TREE_R * Math.pow(Math.max(0, 1 - t), 1.08);

/** Bộ sinh số ngẫu nhiên có seed để mọi lần tải cây trông giống nhau. */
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

/** Lấy mẫu t ∈ [0,1] với mật độ tỉ lệ diện tích tán (nhiều ở gốc hơn ở ngọn). */
export const sampleT = (u: number) => 1 - Math.sqrt(1 - u);

export function spiralPoint(t: number, turns: number, phase: number, offset = 0, out = new THREE.Vector3()) {
  const th = t * turns * Math.PI * 2 + phase;
  const r = radiusAt(t) + offset;
  return out.set(Math.cos(th) * r, TREE_Y0 + t * TREE_H, Math.sin(th) * r);
}

/** Vị trí khi "tung": phân bố trong khối cầu dẹt quanh cây. */
export function scatterPoint(rand: () => number, radius = 15, out = new THREE.Vector3()) {
  const u = rand();
  const v = rand();
  const th = u * Math.PI * 2;
  const ph = Math.acos(2 * v - 1);
  const r = radius * Math.cbrt(rand()) * 0.9 + 2;
  return out.set(Math.sin(ph) * Math.cos(th) * r, 6 + Math.cos(ph) * r * 0.55, Math.sin(ph) * Math.sin(th) * r);
}

export const PALETTE = ['#ff3b6b', '#ffd23f', '#3be8ff', '#b06bff', '#4dff8f', '#ff8a3b', '#ff5ce1', '#6b8cff'];

/** Chuẩn hoá hệ số scatter riêng cho từng phần tử (bay lệch nhịp cho tự nhiên). */
export const staggered = (scatter: number, r: number) => {
  const x = Math.min(1, Math.max(0, scatter * 1.35 - r * 0.35));
  return x * x * (3 - 2 * x);
};
