import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { motion, nightAmount } from '../motion';
import { GeoBuilder, PRIM } from './geom';
import { rng } from './treeMath';
import { heightAt } from './world';

const UP = new THREE.Vector3(0, 1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const SPEED = 6.5; // đơn vị/giây
const S = 1.35; // tỉ lệ đoàn xe

/**
 * Quỹ đạo số 8 khép kín quanh cây và làng.
 * Ở giữa (điểm giao) bay vọt lên cao hơn ngọn cây; ở hai vòng luôn cao hơn mái nhà; không chạm rừng/núi.
 */
function figureEight() {
  const pts: THREE.Vector3[] = [];
  const N = 56;
  const rot = 0.45;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const x0 = 23 * Math.sin(t);
    const z0 = 26 * Math.sin(t) * Math.cos(t);
    const x = x0 * Math.cos(rot) - z0 * Math.sin(rot);
    const z = x0 * Math.sin(rot) + z0 * Math.cos(rot);
    const y = 11 + 1.8 * Math.sin(2 * t + 0.7) + 7 * Math.exp(-(x * x + z * z) / 40);
    pts.push(new THREE.Vector3(x, y, z));
  }
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}

// ---------- Mô hình (hướng tiến = +X) ----------
function sleighGeometry() {
  const b = new GeoBuilder();
  const g = new GeoBuilder();
  const RED = '#b3122b';
  const GOLD = '#d8b04a';
  // thân xe, đầu cong, lưng ghế
  b.add(PRIM.box, RED, [0, 0.55, 0], [0, 0, 0], [1.6, 0.5, 0.95]);
  b.add(PRIM.box, RED, [0.72, 0.78, 0], [0, 0, 0.35], [0.35, 0.65, 0.95]);
  b.add(PRIM.box, RED, [-0.78, 0.98, 0], [0, 0, -0.15], [0.22, 0.95, 0.95]);
  for (const z of [0.49, -0.49]) {
    b.add(PRIM.box, GOLD, [0, 0.82, z], [0, 0, 0], [1.6, 0.06, 0.04]);
    b.add(PRIM.box, GOLD, [0, 0.32, z], [0, 0, 0], [1.6, 0.05, 0.04]);
    // ván trượt + mũi cong + thanh đỡ
    b.add(PRIM.box, GOLD, [0.05, 0.08, z * 0.85], [0, 0, 0], [2.1, 0.06, 0.07]);
    b.add(PRIM.torus, GOLD, [1.08, 0.3, z * 0.85], [0, 0, 0], [0.42, 0.42, 0.3]);
    for (const x of [-0.6, 0.55]) b.add(PRIM.cyl6, GOLD, [x, 0.2, z * 0.85], [0, 0, 0], [0.06, 0.25, 0.06]);
  }
  b.add(PRIM.torus, GOLD, [0.92, 1.1, 0], [Math.PI / 2, 0, 0], [0.35, 0.35, 0.6]);
  // túi quà + quà ló ra
  b.add(PRIM.sphereHi, '#7a3b2a', [-0.42, 1.08, 0], [0, 0, 0], [0.95, 0.85, 0.85]);
  b.add(PRIM.box, '#2e6b3c', [-0.5, 1.5, 0.15], [0.2, 0.4, 0.1], 0.3);
  b.add(PRIM.box, '#1f5f8b', [-0.3, 1.48, -0.2], [0.1, 0.8, -0.2], 0.26);
  b.add(PRIM.box, '#d9a521', [-0.6, 1.44, -0.12], [0.3, 0.2, 0.3], 0.22);
  // Ông già Noel
  b.add(PRIM.sphereHi, '#c4162f', [0.2, 1.08, 0], [0, 0, 0], [0.8, 0.85, 0.8]);
  b.add(PRIM.cyl, '#1b1b1b', [0.2, 1.0, 0], [0, 0, 0], [0.82, 0.1, 0.82]);
  b.add(PRIM.box, '#d8b04a', [0.6, 1.0, 0], [0, 0, 0], [0.04, 0.12, 0.14]);
  b.add(PRIM.sphereHi, '#f1c9a5', [0.25, 1.62, 0], [0, 0, 0], 0.42);
  b.add(PRIM.sphereHi, '#f7f7f7', [0.38, 1.47, 0], [0, 0, 0], [0.32, 0.38, 0.4]);
  b.add(PRIM.sphere, '#f7f7f7', [0.44, 1.58, 0], [0, 0, 0], [0.12, 0.08, 0.28]);
  b.add(PRIM.sphere, '#e8a08a', [0.46, 1.64, 0], [0, 0, 0], 0.08);
  for (const z of [0.08, -0.08]) b.add(PRIM.sphere, '#1b1b1b', [0.44, 1.72, z], [0, 0, 0], 0.045);
  b.add(PRIM.cone, '#c4162f', [0.15, 2.02, 0], [0, 0, 0.5], [0.45, 0.6, 0.45]);
  b.add(PRIM.torus, '#f7f7f7', [0.22, 1.8, 0], [Math.PI / 2, 0, 0], [0.42, 0.42, 0.5]);
  b.add(PRIM.sphere, '#f7f7f7', [-0.08, 2.22, 0], [0, 0, 0], 0.16);
  for (const z of [0.3, -0.3]) {
    b.beam([0.2, 1.3, z], [0.72, 1.12, z * 0.7], 0.16, '#c4162f');
    b.add(PRIM.sphere, '#1b1b1b', [0.76, 1.1, z * 0.68], [0, 0, 0], 0.13);
  }
  // đèn lồng đầu xe (phát sáng ban đêm)
  b.add(PRIM.box, '#222', [1.02, 1.32, 0], [0, 0, 0], [0.16, 0.22, 0.16]);
  g.add(PRIM.box, '#ffffff', [1.02, 1.32, 0], [0, 0, 0], [0.12, 0.17, 0.18]);
  return { solid: b.build(), glow: g.build() };
}

function reindeerGeometry() {
  const b = new GeoBuilder();
  const BROWN = '#7b5234';
  const ANT = '#cdb48c';
  b.add(PRIM.sphereHi, BROWN, [0, 1.0, 0], [0, 0, 0], [1.15, 0.55, 0.5]);
  b.add(PRIM.sphere, '#a57a52', [0.05, 0.86, 0], [0, 0, 0], [0.8, 0.28, 0.38]);
  b.beam([0.42, 1.12, 0], [0.7, 1.55, 0], 0.22, BROWN);
  b.add(PRIM.sphereHi, BROWN, [0.82, 1.62, 0], [0, 0, -0.3], [0.48, 0.3, 0.3]);
  b.add(PRIM.sphere, '#5a3a24', [1.03, 1.55, 0], [0, 0, 0], [0.18, 0.15, 0.17]);
  b.add(PRIM.sphere, '#1b1b1b', [1.11, 1.56, 0], [0, 0, 0], 0.07);
  for (const z of [0.1, -0.1]) {
    b.add(PRIM.sphere, '#111', [0.9, 1.7, z], [0, 0, 0], 0.04);
    b.add(PRIM.cone, BROWN, [0.72, 1.78, z * 1.7], [z * 6, 0, 0.4], [0.07, 0.18, 0.07]);
    // gạc phân nhánh
    const zz = z * 1.2;
    b.beam([0.74, 1.76, zz], [0.62, 2.15, zz * 2.2], 0.04, ANT);
    b.beam([0.66, 2.0, zz * 1.8], [0.78, 2.22, zz * 2.4], 0.035, ANT);
    b.beam([0.63, 2.12, zz * 2.1], [0.5, 2.3, zz * 2.6], 0.035, ANT);
  }
  b.add(PRIM.sphere, '#f2efe6', [-0.6, 1.12, 0], [0, 0, 0], 0.14);
  // dây cương đỏ + chuông vàng
  b.add(PRIM.torus, '#b3122b', [0.25, 1.0, 0], [0, Math.PI / 2, 0], [0.6, 0.6, 0.3]);
  b.add(PRIM.sphere, '#d8b04a', [0.25, 0.72, 0], [0, 0, 0], 0.1);
  return b.build();
}

function legGeometry() {
  const b = new GeoBuilder();
  b.add(PRIM.cyl6, '#6a4529', [0, -0.38, 0], [0, 0, 0], [0.1, 0.76, 0.1]);
  b.add(PRIM.cyl6, '#2a1d14', [0, -0.8, 0], [0, 0, 0], [0.12, 0.1, 0.12]);
  return b.build();
}

const LEGS: [number, number, number][] = [
  [0.36, 0.17, 0],
  [0.36, -0.17, Math.PI],
  [-0.38, 0.17, Math.PI * 0.5],
  [-0.38, -0.17, Math.PI * 1.5],
];

// ---------- Vệt tuyết lấp lánh (ring buffer, không cấp phát mỗi frame) ----------
function useTrail(count: number) {
  return useMemo(() => {
    const pos = new Float32Array(count * 3).fill(-999);
    const birth = new Float32Array(count).fill(-100);
    const seed = new Float32Array(count);
    const rand = rng(12);
    for (let i = 0; i < count; i++) seed[i] = rand();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aBirth', new THREE.BufferAttribute(birth, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uNight: { value: 1 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uPixelRatio;
        attribute float aBirth;
        attribute float aSeed;
        varying float vA;
        varying float vS;
        void main() {
          float age = uTime - aBirth;
          float a = clamp(1.0 - age / 2.2, 0.0, 1.0);
          vec3 p = position;
          p.y -= age * 0.55;
          p.x += sin(aSeed * 40.0 + age * 3.0) * 0.18 * age;
          p.z += cos(aSeed * 30.0 + age * 2.0) * 0.18 * age;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (35.0 + aSeed * 55.0) * a * uPixelRatio / max(-mv.z, 0.5);
          gl_Position = projectionMatrix * mv;
          vA = a;
          vS = aSeed;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime, uNight;
        varying float vA;
        varying float vS;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float tw = 0.55 + 0.45 * sin(uTime * 22.0 + vS * 60.0);
          vec3 c = mix(vec3(1.0, 0.8, 0.4), vec3(0.85, 0.93, 1.0), vS) * mix(1.4, 2.6, uNight) * tw;
          gl_FragColor = vec4(c, smoothstep(0.5, 0.0, d) * vA);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry: g, material: m, pos, birth, head: { i: 0 }, count };
  }, [count]);
}

// ---------- Ánh sáng của xe: dây đèn viền thành xe, ván trượt phát sáng, quầng sáng ----------
const BULB_COLORS = ['#ff4040', '#ffd24a', '#45e07a', '#4aa8ff', '#ffffff'];

function sleighLightsGeometry() {
  const b = new GeoBuilder();
  let k = 0;
  // dây đèn dọc hai mép trên thành xe và quanh lưng ghế
  for (const z of [0.5, -0.5]) {
    for (let i = 0; i <= 12; i++) b.add(PRIM.sphere, BULB_COLORS[k++ % BULB_COLORS.length], [-0.8 + i * 0.13, 0.87, z], [0, 0, 0], 0.075);
  }
  for (let i = 0; i <= 6; i++) b.add(PRIM.sphere, BULB_COLORS[k++ % BULB_COLORS.length], [-0.86, 0.6 + i * 0.13, -0.45 + i * 0.15], [0, 0, 0], 0.075);
  // ván trượt phát sáng (dải mảnh ngay dưới ván vàng)
  for (const z of [0.5, -0.5]) b.add(PRIM.box, '#ffcf7a', [0.05, 0.03, z * 0.85], [0, 0, 0], [2.0, 0.03, 0.05]);
  return b.build();
}

function makeBulbMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uNight: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      uniform float uTime;
      varying vec3 vColor;
      varying float vTw;
      void main() {
        vColor = color;
        vTw = 0.55 + 0.45 * sin(uTime * 5.0 + position.x * 23.0 + position.y * 17.0 + position.z * 11.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      varying vec3 vColor;
      varying float vTw;
      void main() {
        // ban ngày vẫn sáng nhẹ, ban đêm rực lên (vượt ngưỡng bloom)
        gl_FragColor = vec4(vColor * mix(0.9, 2.6, uNight) * mix(0.75, 1.0, vTw), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Quầng sáng (Points cộng sáng) tại các điểm phát sáng, cập nhật vị trí mỗi frame. */
function makeHalo(n: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uProj: { value: 800 }, uI: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uProj;
      attribute vec3 aColor;
      attribute float aSize;
      varying vec3 vC;
      void main() {
        vC = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uProj / max(-mv.z, 0.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uI;
      varying vec3 vC;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = pow(max(0.0, 1.0 - d * 2.0), 2.2) * uI;
        gl_FragColor = vec4(vC * a, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return { g, m };
}

// ---------- Hộp quà thả xuống ----------
const GIFT_POOL = 8;
const GIFT_COLORS = ['#b3122b', '#1f5f8b', '#2e6b3c', '#7a2b8f', '#d9a521', '#e7e2d6'];

export function Santa({ reindeer, trail, shadows }: { reindeer: number; trail: number; shadows: boolean }) {
  const curve = useMemo(figureEight, []);
  const length = useMemo(() => curve.getLength(), [curve]);
  const sleigh = useMemo(sleighGeometry, []);
  const deerGeo = useMemo(reindeerGeometry, []);
  const legGeo = useMemo(legGeometry, []);
  const solidMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }), []);
  const glowMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a1a0c', emissive: '#ffcf7a', emissiveIntensity: 3 }), []);
  const reinGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(reindeer * 2 * 3), 3));
    return g;
  }, [reindeer]);
  const reinMat = useMemo(() => new THREE.LineBasicMaterial({ color: '#c9a44c' }), []);
  const giftBox = useMemo(() => new THREE.BoxGeometry(0.55, 0.45, 0.55), []);
  const giftRibbon = useMemo(() => {
    const b = new GeoBuilder();
    b.add(PRIM.box, '#f0d27a', [0, 0, 0], [0, 0, 0], [0.12, 0.47, 0.57]);
    b.add(PRIM.box, '#f0d27a', [0, 0, 0], [0, 0, 0], [0.57, 0.47, 0.12]);
    b.add(PRIM.torus, '#f0d27a', [0, 0.26, 0], [0, 0, 0], 0.16);
    return b.build();
  }, []);
  const giftMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.5 }), []);
  const ribbonMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.3 }), []);
  const tr = useTrail(trail);
  const bulbGeo = useMemo(sleighLightsGeometry, []);
  const bulbMat = useMemo(makeBulbMaterial, []);
  const noseGeo = useMemo(() => new THREE.SphereGeometry(0.14, 12, 8), []);
  const noseMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff1a1a', emissiveIntensity: 2 }), []);
  const halo = useMemo(() => {
    const h = makeHalo(3);
    const col = h.g.attributes.aColor as THREE.BufferAttribute;
    const sz = h.g.attributes.aSize as THREE.BufferAttribute;
    col.setXYZ(0, 1.0, 0.72, 0.35); sz.setX(0, 2.2); // đèn lồng
    col.setXYZ(1, 1.0, 0.55, 0.3); sz.setX(1, 5.5);  // quầng ấm quanh xe
    col.setXYZ(2, 1.0, 0.12, 0.08); sz.setX(2, 2.8); // mũi đỏ
    return h;
  }, []);
  const lamp = useRef<THREE.PointLight>(null);
  const size = useThree((s) => s.size);
  useEffect(
    () => () => {
      [bulbGeo, noseGeo, halo.g].forEach((g) => g.dispose());
      [bulbMat, noseMat, halo.m].forEach((m) => m.dispose());
    },
    [bulbGeo, noseGeo, halo, bulbMat, noseMat],
  );
  const dpr = useThree((s) => s.viewport.dpr);

  useEffect(
    () => () => {
      [sleigh.solid, sleigh.glow, deerGeo, legGeo, reinGeo, giftBox, giftRibbon, tr.geometry].forEach((g) => g.dispose());
      [solidMat, glowMat, reinMat, giftMat, ribbonMat, tr.material].forEach((m) => m.dispose());
    },
    [sleigh, deerGeo, legGeo, reinGeo, giftBox, giftRibbon, tr, solidMat, glowMat, reinMat, giftMat, ribbonMat],
  );

  const sleighRef = useRef<THREE.Group>(null);
  const deerRefs = useRef<(THREE.Group | null)[]>([]);
  const legRefs = useRef<(THREE.Group | null)[]>([]);
  const boxRef = useRef<THREE.InstancedMesh>(null);
  const ribRef = useRef<THREE.InstancedMesh>(null);

  const gifts = useMemo(
    () => Array.from({ length: GIFT_POOL }, () => ({ active: false, p: new THREE.Vector3(), v: new THREE.Vector3(), rot: new THREE.Euler(), spin: 0, t: 0, landed: false })),
    [],
  );
  useLayoutEffect(() => {
    const m = boxRef.current;
    if (!m) return;
    const c = new THREE.Color();
    const o = new THREE.Object3D();
    o.scale.setScalar(0.0001);
    o.updateMatrix();
    for (let i = 0; i < GIFT_POOL; i++) {
      m.setColorAt(i, c.set(GIFT_COLORS[i % GIFT_COLORS.length]));
      m.setMatrixAt(i, o.matrix);
      ribRef.current?.setMatrixAt(i, o.matrix);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, []);

  // đối tượng tạm cấp phát 1 lần, tái sử dụng mỗi frame
  const st = useMemo(
    () => ({
      u: 0.1, bank: 0, giftSeen: motion.giftRequests, slot: 0,
      p: new THREE.Vector3(), t: new THREE.Vector3(), t2: new THREE.Vector3(), side: new THREE.Vector3(), up: new THREE.Vector3(),
      m: new THREE.Matrix4(), q: new THREE.Quaternion(), qr: new THREE.Quaternion(), v: new THREE.Vector3(), hands: new THREE.Vector3(),
      o: new THREE.Object3D(), rand: rng(3),
    }),
    [],
  );

  /** Đặt vị trí + hướng theo đường cong tại u, có nghiêng (bank) và lệch ngang. */
  const place = (obj: THREE.Object3D, u: number, lateral: number, bank: number) => {
    curve.getPointAt(u, st.p);
    curve.getTangentAt(u, st.t);
    st.side.crossVectors(st.t, UP).normalize();
    st.up.crossVectors(st.side, st.t).normalize();
    st.m.makeBasis(st.t, st.up, st.side);
    obj.quaternion.setFromRotationMatrix(st.m);
    st.qr.setFromAxisAngle(AXIS_X, bank);
    obj.quaternion.multiply(st.qr);
    obj.position.copy(st.p).addScaledVector(st.side, lateral);
  };

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const time = state.clock.elapsedTime;
    st.u = (st.u + (dt * SPEED) / length) % 1;

    // độ nghiêng khi vào cua: dựa trên độ đổi hướng của tiếp tuyến
    curve.getTangentAt(st.u, st.t);
    curve.getTangentAt((st.u + 0.012) % 1, st.t2);
    const turn = st.t.x * st.t2.z - st.t.z * st.t2.x; // thành phần y của t × t2 (đổi dấu theo quy ước)
    st.bank = THREE.MathUtils.damp(st.bank, THREE.MathUtils.clamp(turn * 3.2, -0.6, 0.6), 3, dt);

    const sl = sleighRef.current;
    if (sl) {
      place(sl, st.u, 0, st.bank);
      sl.position.y += Math.sin(time * 2.2) * 0.08;
      st.hands.set(0.8, 1.1, 0).applyMatrix4(sl.matrixWorld);
    }

    // tuần lộc: mỗi con bám theo đường cong ở vị trí riêng phía trước xe
    const reinPos = reinGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < reindeer; k++) {
      const g = deerRefs.current[k];
      if (!g) continue;
      const row = Math.floor(k / 2);
      const lateral = (k % 2 === 0 ? 0.55 : -0.55) * S;
      const uk = (st.u + ((2.4 + row * 1.7) * S) / length) % 1;
      const phase = k * 1.37;
      place(g, uk, lateral, st.bank * 0.8);
      const gait = time * 11 + phase;
      g.position.y += (Math.abs(Math.sin(gait)) * 0.16 - 0.08) * S; // nhấp nhô lệch nhịp
      g.rotateZ(Math.sin(gait) * 0.06);
      for (let l = 0; l < 4; l++) {
        const leg = legRefs.current[k * 4 + l];
        if (leg) leg.rotation.z = Math.sin(gait + LEGS[l][2]) * 0.75;
      }
      // dây cương từ tay ông già Noel tới ngực tuần lộc
      st.v.set(0.45 * S, 1.05 * S, 0).applyQuaternion(g.quaternion).add(g.position);
      reinPos.setXYZ(k * 2, st.hands.x, st.hands.y, st.hands.z);
      reinPos.setXYZ(k * 2 + 1, st.v.x, st.v.y, st.v.z);
    }
    reinPos.needsUpdate = true;

    // vệt tuyết lấp lánh phía sau xe
    if (sl) {
      for (let e = 0; e < 3; e++) {
        const i = tr.head.i;
        tr.head.i = (i + 1) % tr.count;
        st.v.set(-1.1 - st.rand() * 0.4, 0.2 + st.rand() * 0.3, (st.rand() - 0.5) * 0.9).applyMatrix4(sl.matrixWorld);
        tr.pos[i * 3] = st.v.x;
        tr.pos[i * 3 + 1] = st.v.y;
        tr.pos[i * 3 + 2] = st.v.z;
        tr.birth[i] = time;
      }
      tr.geometry.attributes.position.needsUpdate = true;
      tr.geometry.attributes.aBirth.needsUpdate = true;
    }
    tr.material.uniforms.uTime.value = time;
    tr.material.uniforms.uPixelRatio.value = dpr;
    const night = nightAmount();
    tr.material.uniforms.uNight.value = night;
    glowMat.emissiveIntensity = 0.4 + 3 * night; // đèn lồng
    bulbMat.uniforms.uTime.value = time;
    bulbMat.uniforms.uNight.value = night;
    if (lamp.current) lamp.current.intensity = 26 * night;
    // quầng sáng: đèn lồng, giữa xe, mũi đỏ của tuần lộc dẫn đầu
    const hp = halo.g.attributes.position as THREE.BufferAttribute;
    if (sl) {
      st.v.set(1.02, 1.32, 0).applyMatrix4(sl.matrixWorld);
      hp.setXYZ(0, st.v.x, st.v.y, st.v.z);
      st.v.set(0, 0.9, 0).applyMatrix4(sl.matrixWorld);
      hp.setXYZ(1, st.v.x, st.v.y, st.v.z);
    }
    const lead = deerRefs.current[Math.max(0, reindeer - 2)];
    if (lead) {
      st.v.set(1.2, 1.55, 0).applyMatrix4(lead.matrixWorld);
      hp.setXYZ(2, st.v.x, st.v.y, st.v.z);
    }
    hp.needsUpdate = true;
    halo.m.uniforms.uI.value = 0.25 + 0.75 * night;
    halo.m.uniforms.uProj.value = (size.height * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(25)));
    noseMat.emissiveIntensity = 1.5 + 5 * night * (0.8 + 0.2 * Math.sin(time * 6));

    // thả quà theo yêu cầu (nút 🎁 hoặc cử chỉ)
    if (motion.giftRequests !== st.giftSeen && sl) {
      st.giftSeen = motion.giftRequests;
      const gft = gifts[st.slot++ % GIFT_POOL];
      gft.active = true;
      gft.landed = false;
      gft.t = 0;
      gft.p.copy(sl.position);
      curve.getTangentAt(st.u, st.t);
      gft.v.copy(st.t).multiplyScalar(SPEED * 0.45);
      gft.v.y = 1.5;
      gft.spin = (st.rand() - 0.5) * 6;
      gft.rot.set(0, st.rand() * 6, 0);
    }
    const bm = boxRef.current;
    const rm = ribRef.current;
    if (bm && rm) {
      let changed = false;
      for (let i = 0; i < GIFT_POOL; i++) {
        const gft = gifts[i];
        if (!gft.active) continue;
        changed = true;
        gft.t += dt;
        if (!gft.landed) {
          gft.v.y -= 9.8 * dt;
          gft.p.addScaledVector(gft.v, dt);
          gft.rot.x += gft.spin * dt;
          gft.rot.z += gft.spin * 0.7 * dt;
          const ground = heightAt(gft.p.x, gft.p.z) + 0.23;
          if (gft.p.y <= ground) {
            gft.p.y = ground;
            if (gft.v.y < -3) {
              gft.v.set(gft.v.x * 0.3, -gft.v.y * 0.3, gft.v.z * 0.3); // nảy một lần
            } else {
              gft.landed = true;
              gft.t = 0;
              gft.rot.x = 0;
              gft.rot.z = 0;
            }
          }
        }
        const s = gft.landed ? Math.max(0, 1 - Math.max(0, gft.t - 7) / 0.6) : 1;
        if (s <= 0) gft.active = false;
        st.o.position.copy(gft.p);
        st.o.rotation.copy(gft.rot);
        st.o.scale.setScalar(Math.max(s, 0.0001));
        st.o.updateMatrix();
        bm.setMatrixAt(i, st.o.matrix);
        rm.setMatrixAt(i, st.o.matrix);
      }
      if (changed) {
        bm.instanceMatrix.needsUpdate = true;
        rm.instanceMatrix.needsUpdate = true;
      }
    }
  });

  return (
    <group>
      <group ref={sleighRef} scale={S}>
        <mesh geometry={sleigh.solid} material={solidMat} castShadow={shadows} />
        <mesh geometry={sleigh.glow} material={glowMat} />
        <mesh geometry={bulbGeo} material={bulbMat} />
        <pointLight ref={lamp} position={[0.4, 1.6, 0]} color="#ffc070" intensity={0} distance={18} decay={1.6} />
      </group>
      {Array.from({ length: reindeer }, (_, k) => (
        <group key={k} scale={S} ref={(el) => { deerRefs.current[k] = el; }}>
          <mesh geometry={deerGeo} material={solidMat} castShadow={shadows} />
          {k === Math.max(0, reindeer - 2) && <mesh geometry={noseGeo} material={noseMat} position={[1.15, 1.55, 0]} />}
          {LEGS.map(([x, z], l) => (
            <group key={l} position={[x, 0.86, z]} ref={(el) => { legRefs.current[k * 4 + l] = el; }}>
              <mesh geometry={legGeo} material={solidMat} />
            </group>
          ))}
        </group>
      ))}
      <lineSegments geometry={reinGeo} material={reinMat} frustumCulled={false} />
      <points geometry={tr.geometry} material={tr.material} frustumCulled={false} />
      <points geometry={halo.g} material={halo.m} frustumCulled={false} />
      <instancedMesh ref={boxRef} args={[giftBox, giftMat, GIFT_POOL]} castShadow={shadows} frustumCulled={false} />
      <instancedMesh ref={ribRef} args={[giftRibbon, ribbonMat, GIFT_POOL]} frustumCulled={false} />
    </group>
  );
}
