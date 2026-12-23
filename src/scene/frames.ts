import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Khung ảnh 3D dựng bằng hình học (có độ dày, gờ vát, kim loại phản chiếu môi trường).
 * Mỗi kiểu khung = vài phần (geometry + vật liệu dùng chung cho mọi ảnh) + ô ảnh (kích thước, hình dạng, vị trí).
 * Mọi khung nằm gọn trong khoảng ~1.1 × 1.35 đơn vị, mặt trước hướng +Z.
 */

export type PhotoShape = 0 | 1 | 2; // 0 chữ nhật, 1 tròn, 2 bầu dục

export interface FramePart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  position?: [number, number, number];
}

export interface FrameKit {
  parts: FramePart[];
  /** ô ảnh: rộng, cao, tâm (x, y), độ sâu mặt trước / mặt sau */
  photo: { w: number; h: number; x: number; y: number; zFront: number; zBack: number; shape: PhotoShape };
}

// ---------- Vật liệu dùng chung ----------
function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6b3d1d';
  g.fillRect(0, 0, 256, 256);
  // vân gỗ: nhiều đường cong mảnh sáng/tối
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * 256;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(40,18,6,0.35)' : 'rgba(170,110,60,0.25)';
    g.lineWidth = 0.6 + Math.random() * 2.2;
    g.beginPath();
    for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 4 + Math.sin(x * 0.11 + i * 3) * 1.5);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2.5, 2.5);
  t.anisotropy = 4;
  return t;
}

let mats: ReturnType<typeof makeMaterials> | null = null;
function makeMaterials() {
  return {
    paper: new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.85, emissive: '#2a2622', emissiveIntensity: 0.4 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.5, metalness: 0.05, emissive: '#3a1c0a', emissiveIntensity: 0.35 }),
    gold: new THREE.MeshStandardMaterial({ color: '#d9a93a', roughness: 0.26, metalness: 1, envMapIntensity: 1.6, emissive: '#3a2400', emissiveIntensity: 0.25 }),
    darkBack: new THREE.MeshStandardMaterial({ color: '#2a1d14', roughness: 0.9 }),
    glass: new THREE.MeshStandardMaterial({
      color: '#dfefff', roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.2, envMapIntensity: 2.5, depthWrite: false,
    }),
    snow: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.15 }),
    giftRed: new THREE.MeshStandardMaterial({ color: '#b3122b', roughness: 0.45, metalness: 0.15, emissive: '#4a0410', emissiveIntensity: 0.5 }),
    ribbon: new THREE.MeshStandardMaterial({ color: '#f0c44c', roughness: 0.3, metalness: 0.7, envMapIntensity: 1.4 }),
    bauble: new THREE.MeshStandardMaterial({ color: '#a50f25', roughness: 0.15, metalness: 0.6, envMapIntensity: 1.6 }),
  };
}
export function frameMaterials() {
  return (mats ??= makeMaterials());
}

// ---------- Tiện ích hình học ----------
function roundedRect(path: THREE.Path, w: number, h: number, r: number) {
  const x = -w / 2;
  const y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
  return path;
}

/** Khung có lỗ, đùn nổi với gờ vát; mặt trước tại z = depth + bevel. */
function extrudedFrame(outer: THREE.Shape, hole: THREE.Path, depth: number, bevel: number, segs = 2) {
  outer.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: segs, curveSegments: 24 });
  g.translate(0, 0, -depth / 2);
  return g;
}

function moved(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s),
  );
  const out = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m);
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') out.deleteAttribute(k);
  if (!out.attributes.uv) out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  return out;
}
const merge = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs)!;

// ---------- 6 kiểu khung ----------
function polaroid(): FrameKit {
  const m = frameMaterials();
  const card = new THREE.BoxGeometry(1.0, 1.24, 0.03);
  return {
    parts: [{ geometry: card, material: m.paper }],
    photo: { w: 0.86, h: 0.86, x: 0, y: 0.12, zFront: 0.0165, zBack: -0.0165, shape: 0 },
  };
}

function wood(): FrameKit {
  const m = frameMaterials();
  const W = 1.08, H = 1.32, w = 0.78, h = 1.02;
  const frame = extrudedFrame(roundedRect(new THREE.Shape(), W, H, 0.02) as THREE.Shape, roundedRect(new THREE.Path(), w, h, 0.01), 0.07, 0.045, 3);
  const lip = extrudedFrame(roundedRect(new THREE.Shape(), w + 0.05, h + 0.05, 0.01) as THREE.Shape, roundedRect(new THREE.Path(), w - 0.01, h - 0.01, 0.005), 0.02, 0.012, 1);
  lip.translate(0, 0, 0.045);
  const back = new THREE.BoxGeometry(W - 0.06, H - 0.06, 0.02);
  back.translate(0, 0, -0.03);
  return {
    parts: [
      { geometry: frame, material: m.wood },
      { geometry: lip, material: m.gold },
      { geometry: back, material: m.darkBack },
    ],
    photo: { w: w - 0.01, h: h - 0.01, x: 0, y: 0, zFront: 0.0, zBack: -0.042, shape: 0 },
  };
}

function baroque(): FrameKit {
  const m = frameMaterials();
  // mép ngoài gợn sóng
  const outer = new THREE.Shape();
  const N = 120;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    // siêu ellipse (gần chữ nhật bo góc) + gợn sóng
    const p = 4;
    const k = Math.pow(Math.pow(Math.abs(c), p) + Math.pow(Math.abs(s), p), -1 / p);
    const wob = 1 + 0.035 * Math.sin(a * 22);
    const x = c * k * 0.54 * wob, y = s * k * 0.66 * wob;
    if (i === 0) outer.moveTo(x, y);
    else outer.lineTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absellipse(0, 0, 0.36, 0.47, 0, Math.PI * 2, true, 0);
  const frame = extrudedFrame(outer, hole, 0.06, 0.05, 4);
  // vòng hạt quanh ô bầu dục + hoa văn góc + chóp đỉnh
  const bits: THREE.BufferGeometry[] = [];
  const bead = new THREE.SphereGeometry(0.022, 8, 6);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    bits.push(moved(bead, Math.cos(a) * 0.395, Math.sin(a) * 0.505, 0.085));
  }
  const scroll = new THREE.TorusGeometry(0.07, 0.022, 8, 16, Math.PI * 1.5);
  const ball = new THREE.SphereGeometry(0.045, 12, 8);
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    bits.push(moved(scroll, sx * 0.42, sy * 0.54, 0.09, 0, 0, Math.atan2(sy, sx)));
    bits.push(moved(ball, sx * 0.46, sy * 0.58, 0.1));
  }
  bits.push(moved(new THREE.TorusGeometry(0.09, 0.025, 8, 20), 0, 0.72, 0.03));
  bits.push(moved(new THREE.SphereGeometry(0.06, 12, 8), 0, 0.66, 0.08));
  const back = new THREE.CylinderGeometry(0.5, 0.5, 0.02, 32);
  return {
    parts: [
      { geometry: frame, material: m.gold },
      { geometry: merge(bits), material: m.gold },
      { geometry: moved(back, 0, 0, -0.025, Math.PI / 2, 0, 0, [0.9, 1, 1.15]), material: m.darkBack },
    ],
    photo: { w: 0.74, h: 0.96, x: 0, y: 0, zFront: 0.0, zBack: -0.037, shape: 2 },
  };
}

function snowGlobe(): FrameKit {
  const m = frameMaterials();
  const R = 0.5;
  const cy = 0.12;
  const glass = new THREE.SphereGeometry(R, 32, 20);
  glass.translate(0, cy, 0);
  // đế tiện tròn bằng gỗ + viền vàng
  const prof = [
    new THREE.Vector2(0.0, -0.66), new THREE.Vector2(0.46, -0.66), new THREE.Vector2(0.48, -0.6), new THREE.Vector2(0.42, -0.5),
    new THREE.Vector2(0.36, -0.36), new THREE.Vector2(0.34, -0.3), new THREE.Vector2(0.0, -0.3),
  ];
  const base = new THREE.LatheGeometry(prof, 28);
  const band = moved(new THREE.TorusGeometry(0.37, 0.025, 8, 32), 0, -0.36, 0, Math.PI / 2);
  // bông tuyết tĩnh trong quả cầu + lớp tuyết dưới đáy
  const flakes: THREE.BufferGeometry[] = [];
  const f = new THREE.SphereGeometry(0.014, 6, 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 40; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.4, y = cy + (rnd() - 0.4) * 0.75;
    flakes.push(moved(f, Math.cos(a) * r, y, 0.06 + Math.sin(a) * r * 0.5));
  }
  const drift = moved(new THREE.SphereGeometry(0.42, 24, 8, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), 0, cy + 0.02, 0);
  flakes.push(drift);
  return {
    parts: [
      { geometry: base, material: m.wood },
      { geometry: band, material: m.gold },
      { geometry: merge(flakes), material: m.snow },
      { geometry: glass, material: m.glass },
    ],
    photo: { w: 0.78, h: 0.78, x: 0, y: cy, zFront: 0.0, zBack: -0.004, shape: 1 },
  };
}

function giftBox(): FrameKit {
  const m = frameMaterials();
  const S = 0.92, D = 0.5;
  const body = new THREE.BoxGeometry(S, S * 0.9, D);
  body.translate(0, -0.12, 0);
  const lid = new THREE.BoxGeometry(S + 0.06, 0.14, D + 0.06);
  lid.translate(0, 0.4, 0);
  const rib: THREE.BufferGeometry[] = [];
  // ruy băng quấn dọc qua nắp và hông, chừa mặt trước cho ảnh
  rib.push(moved(new THREE.BoxGeometry(0.1, 0.16, D + 0.08), 0, 0.4, 0));
  rib.push(moved(new THREE.BoxGeometry(S + 0.08, 0.16, 0.1), 0, 0.4, 0));
  rib.push(moved(new THREE.BoxGeometry(0.1, S * 0.9 + 0.02, 0.02), 0, -0.12, -D / 2 - 0.006));
  for (const sx of [1, -1]) rib.push(moved(new THREE.BoxGeometry(0.02, S * 0.9 + 0.02, 0.1), sx * (S / 2 + 0.006), -0.12, 0));
  // nơ: hai vòng + nút + hai đuôi
  const loop = new THREE.TorusGeometry(0.12, 0.035, 8, 20);
  rib.push(moved(loop, -0.12, 0.55, 0, 0, 0.35, 0.5, [1, 0.75, 1]));
  rib.push(moved(loop, 0.12, 0.55, 0, 0, -0.35, -0.5, [1, 0.75, 1]));
  rib.push(moved(new THREE.SphereGeometry(0.06, 12, 8), 0, 0.5, 0));
  // khung vàng quanh ảnh ở mặt trước
  const W = 0.72, H = 0.62;
  const lip = extrudedFrame(roundedRect(new THREE.Shape(), W + 0.08, H + 0.08, 0.02) as THREE.Shape, roundedRect(new THREE.Path(), W, H, 0.01), 0.01, 0.012, 1);
  lip.translate(0, -0.12, D / 2 + 0.012);
  rib.push(moved(lip, 0, 0, 0));
  for (const g of rib) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  return {
    parts: [
      { geometry: merge([body.toNonIndexed(), lid.toNonIndexed()]), material: m.giftRed },
      { geometry: merge(rib.map((g) => (g.index ? g.toNonIndexed() : g))), material: m.ribbon },
    ],
    photo: { w: W, h: H, x: 0, y: -0.12, zFront: D / 2 + 0.004, zBack: -D / 2 - 0.004, shape: 0 },
  };
}

function bauble(): FrameKit {
  const m = frameMaterials();
  // quả châu dẹt: đĩa phồng hai mặt, viền vàng, chóp + móc treo
  const body = new THREE.SphereGeometry(0.55, 40, 24);
  body.scale(1, 1, 0.22);
  body.translate(0, -0.05, 0);
  const rim = moved(new THREE.TorusGeometry(0.47, 0.03, 10, 48), 0, -0.05, 0.05);
  const rimB = moved(new THREE.TorusGeometry(0.47, 0.03, 10, 48), 0, -0.05, -0.05);
  const cap = moved(new THREE.CylinderGeometry(0.1, 0.12, 0.14, 16), 0, 0.55, 0);
  const capRing = moved(new THREE.TorusGeometry(0.12, 0.018, 8, 20), 0, 0.49, 0, Math.PI / 2);
  const hook = moved(new THREE.TorusGeometry(0.06, 0.014, 8, 16), 0, 0.66, 0, 0, Math.PI / 2);
  return {
    parts: [
      { geometry: body, material: m.bauble },
      { geometry: merge([rim, rimB, cap, capRing, hook]), material: m.gold },
    ],
    photo: { w: 0.86, h: 0.86, x: 0, y: -0.05, zFront: 0.126, zBack: -0.126, shape: 1 },
  };
}

let kits: FrameKit[] | null = null;
/** 6 kiểu khung theo thứ tự FRAME_STYLES (motion.ts). Dựng một lần, dùng chung. */
export function frameKits(): FrameKit[] {
  return (kits ??= [polaroid(), wood(), baroque(), snowGlobe(), giftBox(), bauble()]);
}
