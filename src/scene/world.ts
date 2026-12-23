/** Bố cục làng tuyết và hàm độ cao địa hình (dùng chung cho mặt đất, nhà, rừng, người tuyết). */

// ---------- Nhiễu giá trị có seed ----------
function hash2(ix: number, iz: number) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export function vnoise(x: number, z: number) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1;
}

export function fbm(x: number, z: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, z * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

export function ridged(x: number, z: number, oct = 4) {
  let s = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(vnoise(x * f, z * f));
    s += a * n * n;
    f *= 2.1;
    a *= 0.5;
  }
  return s;
}

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------- Bố cục ----------
export const LAKE = { x: 15, z: 12, r: 6.2, y: -0.45 };

export interface HouseSpec {
  x: number;
  z: number;
  rot: number;
  // nhà dựng bằng hình học (dự phòng khi thiếu file model)
  w: number;
  d: number;
  wallH: number;
  plaster: string;
  roof: string;
  shutter: string;
  // model GLB (CC0) cho vị trí này
  model: string;
  /** chiều cao sau khi chuẩn hoá (thấp hơn đường bay của xe tuần lộc ~9) */
  height: number;
  /** xoay thêm để mặt tiền của model nhìn về phía cây */
  yaw: number;
}

/** File model nhà (CC0, tải bằng scripts/fetch-assets.sh). */
export const HOUSE_MODELS = ['fantasy-house', 'cottage', 'town-house', 'house-red', 'cabin', 'houses-stack'] as const;

/** Nhà đặt xa cây (bán kính ~23–24) để người xem tập trung vào cây thông; tránh phía trước camera và hồ. */
const HOUSE_RING: [number, number, number, number, number, string, number, number][] = [
  // góc (độ), bán kính, rộng, sâu, cao tường (dự phòng), model, chiều cao model, xoay thêm
  [150, 23.5, 4.2, 3.6, 3.4, 'fantasy-house', 7.2, 0],
  [196, 24, 3.6, 3.4, 3.2, 'cottage', 5.2, 0],
  [240, 23.5, 4.6, 3.8, 3.6, 'town-house', 7.4, 0],
  [285, 24, 3.8, 3.4, 3.1, 'house-red', 5.4, 0],
  [330, 23.5, 3.4, 3.2, 3.0, 'cabin', 4.6, 0],
  [15, 24.5, 3.6, 3.2, 3.0, 'houses-stack', 6.2, 0],
];
const PLASTER = ['#f1e3c4', '#efc6bb', '#f4df9c', '#cfe0e8', '#d9e5c7', '#f1e3c4'];
const ROOF = ['#7b2f25', '#5c3a2b', '#6f3a2c', '#7a3326', '#56372a', '#7b2f25'];
const SHUTTER = ['#2f5d3a', '#8c2f2f', '#2f4f7a', '#6b4a2a', '#2f5d3a', '#8c2f2f'];

export const HOUSES: HouseSpec[] = HOUSE_RING.map(([deg, r, w, d, wallH, model, height, yaw], i) => {
  const a = (deg * Math.PI) / 180;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  return { x, z, rot: Math.atan2(-x, -z), w, d, wallH, plaster: PLASTER[i], roof: ROOF[i], shutter: SHUTTER[i], model, height, yaw };
});

export const SNOWMEN = [
  { x: 4.5, z: 8.5, rot: 0.4 },
  { x: -5.5, z: 7.5, rot: -0.5 },
  { x: -9.5, z: 1.5, rot: -1.2 },
  { x: 7.5, z: -6.5, rot: 2.4 },
];

/** Độ cao mặt đất tại (x, z): cao nguyên phẳng ở giữa, gồ ghề dần ra xa, lõm ở hồ băng. */
export function heightAt(x: number, z: number) {
  const r = Math.hypot(x, z);
  const gentle = fbm(x * 0.07, z * 0.07, 3) * 0.5;
  const rough = fbm(x * 0.03 + 11, z * 0.03 - 7, 4) * 3.4 + ridged(x * 0.035, z * 0.035, 3) * 2.6;
  let h = gentle * sstep(4, 10, r) + rough * sstep(26, 58, r) + sstep(42, 75, r) * 5;
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
  const k = sstep(LAKE.r - 1.2, LAKE.r + 2.8, dl);
  h = LAKE.y * (1 - k) + h * k;
  return h;
}
