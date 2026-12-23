import { useEffect, useMemo, useReducer, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { nightAmount, dayAmount } from '../motion';
import { GeoBuilder, PRIM } from './geom';
import { heightAt, HOUSES, type HouseSpec } from './world';

const WOOD = '#3d2516';
const WOOD_LIGHT = '#5a3a24';
const STONE = '#8b8f98';
const SNOW = '#f1f5fb';
const BRICK = '#8a4b3b';
const BEAM = 0.13;

type V3 = [number, number, number];

/**
 * Dựng một ngôi nhà khung gỗ kiểu Alsace/Bavaria vào 2 builder:
 * `b` = phần đặc (tường, gỗ, mái, tuyết, vòng hoa), `glass` = kính cửa sổ & đèn lồng (phát sáng ban đêm).
 */
function buildHouse(b: GeoBuilder, glass: GeoBuilder, h: HouseSpec, smoke: THREE.Vector3[]) {
  const { w, d, wallH: H } = h;
  const base = heightAt(h.x, h.z);
  const m = new THREE.Matrix4().makeRotationY(h.rot).setPosition(h.x, base, h.z);
  b.base.copy(m);
  glass.base.copy(m);

  const F = 0.35; // chiều cao móng đá
  const top = F + H;
  const roofH = w * 0.78; // mái rất dốc
  const ridge = top + roofH;
  const hw = w / 2;
  const hd = d / 2;

  // Móng đá + tường trát + hồi tam giác
  b.add(PRIM.box, STONE, [0, F / 2 - 0.25, 0], [0, 0, 0], [w + 0.25, F + 0.5, d + 0.25]);
  b.add(PRIM.box, h.plaster, [0, F + H / 2, 0], [0, 0, 0], [w, H, d]);
  const tri = new THREE.Shape([new THREE.Vector2(-hw, 0), new THREE.Vector2(hw, 0), new THREE.Vector2(0, roofH)]);
  const gable = new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false });
  gable.translate(0, 0, -hd);
  b.add(gable, h.plaster, [0, top, 0]);
  gable.dispose();

  // ---- Khung gỗ lộ ngoài: mặt trước/sau (z = ±hd) ----
  const floorY = F + H * 0.5;
  for (const side of [1, -1]) {
    const z = side * (hd + 0.04);
    // xà ngang: chân tường, sàn tầng 2, đỉnh tường
    for (const y of [F + 0.06, floorY, top - 0.06]) b.add(PRIM.box, WOOD, [0, y, z], [0, 0, 0], [w + 0.1, BEAM, BEAM]);
    // cột góc và cột chia
    for (const x of [-hw, -w * 0.18, w * 0.18, hw]) b.add(PRIM.box, WOOD, [x, F + H / 2, z], [0, 0, 0], [BEAM, H, BEAM]);
    // thanh chéo hình "người" ở các ô góc tầng trên
    b.beam([-hw, floorY, z], [-w * 0.18, top, z], BEAM * 0.8, WOOD);
    b.beam([hw, floorY, z], [w * 0.18, top, z], BEAM * 0.8, WOOD);
    // khung hồi: cột vua + 2 kèo + xà chéo
    b.add(PRIM.box, WOOD, [0, top + roofH * 0.45, z], [0, 0, 0], [BEAM, roofH * 0.9, BEAM]);
    b.add(PRIM.box, WOOD, [0, top + roofH * 0.42, z], [0, 0, 0], [w * 0.62, BEAM, BEAM]);
    b.beam([-hw * 0.55, top, z], [0, top + roofH * 0.42, z], BEAM * 0.8, WOOD);
    b.beam([hw * 0.55, top, z], [0, top + roofH * 0.42, z], BEAM * 0.8, WOOD);
  }
  // ---- Khung gỗ mặt hông (x = ±hw) ----
  for (const side of [1, -1]) {
    const x = side * (hw + 0.04);
    for (const y of [F + 0.06, floorY, top - 0.06]) b.add(PRIM.box, WOOD, [x, y, 0], [0, 0, 0], [BEAM, BEAM, d + 0.1]);
    for (const z of [-hd, 0, hd]) b.add(PRIM.box, WOOD, [x, F + H / 2, z], [0, 0, 0], [BEAM, H, BEAM]);
    b.beam([x, F + 0.06, -hd], [x, floorY, 0], BEAM * 0.8, WOOD);
    b.beam([x, F + 0.06, hd], [x, floorY, 0], BEAM * 0.8, WOOD);
  }

  // ---- Mái dốc + lớp tuyết dày ----
  const ov = 0.4; // mái đua
  const ang = Math.atan2(roofH, hw);
  const slab = (hw + ov) / Math.cos(ang);
  for (const s of [1, -1]) {
    const cx = s * Math.cos(ang) * slab * 0.5;
    const cy = ridge - Math.sin(ang) * slab * 0.5;
    const nx = s * Math.sin(ang);
    const ny = Math.cos(ang);
    b.add(PRIM.box, h.roof, [cx + nx * 0.09, cy + ny * 0.09, 0], [0, 0, -s * ang], [slab, 0.18, d + 0.7]);
    b.add(PRIM.box, SNOW, [cx * 0.97 + nx * 0.25, cy + ny * 0.25 + 0.02, 0], [0, 0, -s * ang], [slab * 0.94, 0.16, d + 0.55]);
    // diềm gỗ dưới mái đua phía đầu hồi
    for (const zz of [hd + 0.36, -hd - 0.36]) b.add(PRIM.box, WOOD_LIGHT, [cx, cy - 0.05, zz], [0, 0, -s * ang], [slab, 0.12, 0.08]);
  }
  b.add(PRIM.box, SNOW, [0, ridge + 0.3, 0], [0, 0, Math.PI / 4], [0.32, 0.32, d + 0.55]);

  // ---- Ống khói gạch + nắp tuyết; ghi lại vị trí phun khói ----
  const chX = w * 0.22;
  const chZ = -d * 0.18;
  const chBase = ridge - (chX / hw) * roofH;
  const chTop = ridge + 0.6;
  b.add(PRIM.box, BRICK, [chX, (chBase + chTop) / 2, chZ], [0, 0, 0], [0.5, chTop - chBase + 0.4, 0.5]);
  b.add(PRIM.box, '#3b3b40', [chX, chTop + 0.05, chZ], [0, 0, 0], [0.64, 0.1, 0.64]);
  b.add(PRIM.box, SNOW, [chX, chTop + 0.13, chZ], [0, 0, 0], [0.6, 0.08, 0.6]);
  smoke.push(new THREE.Vector3(chX, chTop + 0.2, chZ).applyMatrix4(m));

  // ---- Cửa sổ chia ô (kính + khung + song chữ thập + cửa chớp + gờ tuyết) ----
  const window = (p: V3, axis: 'z' | 'x', sgn: number, ww = 0.62, wh = 0.78) => {
    const [x, y, z] = p;
    const out = (o: number): V3 => (axis === 'z' ? [x, y, z + sgn * o] : [x + sgn * o, y, z]);
    const sz = (a: number, bb: number, c: number): V3 => (axis === 'z' ? [a, bb, c] : [c, bb, a]);
    glass.add(PRIM.box, '#ffffff', out(0.03), [0, 0, 0], sz(ww, wh, 0.03));
    const fr = 0.06;
    const fo = out(0.06);
    b.add(PRIM.box, WOOD_LIGHT, [fo[0], y + wh / 2, fo[2]], [0, 0, 0], sz(ww + fr * 2, fr, 0.06));
    b.add(PRIM.box, WOOD_LIGHT, [fo[0], y - wh / 2, fo[2]], [0, 0, 0], sz(ww + fr * 2, fr, 0.06));
    const lx = (o: number): V3 => (axis === 'z' ? [x + o, y, fo[2]] : [fo[0], y, z + o]);
    b.add(PRIM.box, WOOD_LIGHT, lx(-ww / 2), [0, 0, 0], sz(fr, wh, 0.06));
    b.add(PRIM.box, WOOD_LIGHT, lx(ww / 2), [0, 0, 0], sz(fr, wh, 0.06));
    // song chữ thập chia 4 ô
    b.add(PRIM.box, WOOD_LIGHT, fo, [0, 0, 0], sz(0.04, wh, 0.05));
    b.add(PRIM.box, WOOD_LIGHT, fo, [0, 0, 0], sz(ww, 0.04, 0.05));
    // cửa chớp
    const sh = out(0.05);
    const shx = (o: number): V3 => (axis === 'z' ? [x + o, y, sh[2]] : [sh[0], y, z + o]);
    b.add(PRIM.box, h.shutter, shx(-(ww / 2 + 0.2)), [0, 0, 0], sz(0.3, wh, 0.05));
    b.add(PRIM.box, h.shutter, shx(ww / 2 + 0.2), [0, 0, 0], sz(0.3, wh, 0.05));
    // bậu cửa có tuyết
    const sill = out(0.12);
    b.add(PRIM.box, WOOD_LIGHT, [sill[0], y - wh / 2 - 0.06, sill[2]], [0, 0, 0], sz(ww + 0.25, 0.06, 0.2));
    b.add(PRIM.box, SNOW, [sill[0], y - wh / 2 - 0.01, sill[2]], [0, 0, 0], sz(ww + 0.2, 0.05, 0.18));
  };

  const y1 = F + H * 0.26;
  const y2 = F + H * 0.74;
  // mặt trước: tầng trệt 2 cửa sổ + cửa ra vào ở giữa, tầng trên 2 cửa sổ, hồi 1 cửa sổ nhỏ
  window([-w * 0.32, y1, hd], 'z', 1);
  window([w * 0.32, y1, hd], 'z', 1);
  window([-w * 0.32, y2, hd], 'z', 1);
  window([w * 0.32, y2, hd], 'z', 1);
  window([0, top + roofH * 0.2, hd], 'z', 1, 0.42, 0.48);
  // mặt sau & hai hông
  window([0, y2, -hd], 'z', -1);
  window([hw, y1, 0.45], 'x', 1, 0.55, 0.7);
  window([hw, y2, -0.45], 'x', 1, 0.55, 0.7);
  window([-hw, y1, -0.45], 'x', -1, 0.55, 0.7);
  window([-hw, y2, 0.45], 'x', -1, 0.55, 0.7);

  // ---- Cửa ra vào + vòng hoa + đèn lồng ----
  const dz = hd + 0.05;
  b.add(PRIM.box, '#5b2f1e', [0, F + 0.75, dz], [0, 0, 0], [0.82, 1.5, 0.08]);
  b.add(PRIM.box, WOOD, [0, F + 1.55, dz + 0.02], [0, 0, 0], [1.0, 0.1, 0.1]);
  b.add(PRIM.box, STONE, [0, F - 0.05, dz + 0.3], [0, 0, 0], [1.1, 0.12, 0.55]);
  b.add(PRIM.torus, '#1e5a33', [0, F + 1.12, dz + 0.08], [0, 0, 0], 0.42);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.add(PRIM.sphere, '#b3122b', [Math.cos(a) * 0.21, F + 1.12 + Math.sin(a) * 0.21, dz + 0.13], [0, 0, 0], 0.06);
  }
  b.add(PRIM.box, '#c4182f', [0, F + 0.94, dz + 0.12], [0, 0, 0], [0.16, 0.1, 0.04]);
  b.add(PRIM.box, '#222', [0.62, F + 1.2, dz + 0.1], [0, 0, 0], [0.16, 0.26, 0.16]);
  glass.add(PRIM.box, '#ffffff', [0.62, F + 1.2, dz + 0.1], [0, 0, 0], [0.12, 0.2, 0.18]);

  // vòng hoa nhỏ treo cửa sổ tầng trên
  b.add(PRIM.torus, '#1e5a33', [-w * 0.32, y2 + 0.05, hd + 0.16], [0, 0, 0], 0.22);
}

/** Khói ống khói: Points, chuyển động hoàn toàn trên GPU. */
function ChimneySmoke({ origins, perHouse }: { origins: THREE.Vector3[]; perHouse: number }) {
  const geometry = useMemo(() => {
    const n = origins.length * perHouse;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    let k = 0;
    origins.forEach((o) => {
      for (let i = 0; i < perHouse; i++, k++) {
        pos.set([o.x, o.y, o.z], k * 3);
        seed[k] = i / perHouse + (k % 7) * 0.013;
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return g;
  }, [origins, perHouse]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uDay: { value: 0 }, uPixelRatio: { value: 1 } },
        vertexShader: /* glsl */ `
          uniform float uTime, uPixelRatio;
          attribute float aSeed;
          varying float vA;
          void main() {
            float age = fract(uTime * 0.12 + aSeed);
            vec3 p = position;
            p.y += age * 5.5;
            p.x += age * age * 2.4 + sin(age * 6.0 + aSeed * 40.0) * 0.35 * age;
            p.z += cos(age * 5.0 + aSeed * 30.0) * 0.3 * age;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (90.0 + age * 360.0) * uPixelRatio / max(-mv.z, 0.5);
            gl_Position = projectionMatrix * mv;
            vA = smoothstep(0.0, 0.08, age) * (1.0 - age) * 0.32;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uDay;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            vec3 c = mix(vec3(0.42, 0.46, 0.56), vec3(0.88, 0.9, 0.93), uDay);
            gl_FragColor = vec4(c, smoothstep(0.5, 0.1, d) * vA);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  const dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uDay.value = dayAmount();
    material.uniforms.uPixelRatio.value = dpr;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

const GLASS_DAY = new THREE.Color('#7f9bb3');
const GLASS_NIGHT = new THREE.Color('#2a1a0c');

/**
 * Phủ tuyết lên mọi mặt hướng lên trời (mái, bậu cửa, mặt đá) của một vật liệu bất kỳ,
 * dựa trên pháp tuyến thế giới + nhiễu để mép tuyết không thẳng tắp.
 */
function addSnow(mat: THREE.Material) {
  if (mat.userData.snow) return;
  mat.userData.snow = true;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowN;\nvarying vec3 vSnowP;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvSnowP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSnowN = normalize(mat3(modelMatrix) * objectNormal);',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowN;\nvarying vec3 vSnowP;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float up = normalize(vSnowN).y;
          float nz = fract(sin(dot(floor(vSnowP.xz * 5.0), vec2(12.9898, 78.233))) * 43758.5453);
          float snow = smoothstep(0.42, 0.62, up + (nz - 0.5) * 0.12);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.99), snow);
        }`,
      );
  };
  mat.needsUpdate = true;
}

/** Tên vật liệu nào là kính cửa sổ (sáng ấm ban đêm). */
const WINDOW_RE = /window|glass/i;

interface Placed {
  spec: HouseSpec;
  object: THREE.Object3D;
  windows: THREE.MeshStandardMaterial[];
  /** điểm đặt đèn lồng (toạ độ thế giới) */
  lanterns: THREE.Vector3[];
}

/** Một nhà GLB: chuẩn hoá kích thước, đặt trên mặt đất, quay mặt tiền về phía cây. */
function useHouseModel(url: string, spec: HouseSpec, shadows: boolean): Placed {
  const gltf = useLoader(GLTFLoader, url);
  return useMemo(() => {
    const root = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const s = spec.height / Math.max(size.y, 1e-3);
    const inner = new THREE.Group();
    root.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    inner.add(root);
    inner.scale.setScalar(s);
    inner.rotation.y = spec.yaw;
    const outer = new THREE.Group();
    outer.add(inner);
    const ground = heightAt(spec.x, spec.z);
    outer.position.set(spec.x, ground - 0.05, spec.z);
    outer.rotation.y = spec.rot;

    const windows: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = shadows;
      m.receiveShadow = shadows;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        if (WINDOW_RE.test(mat.name) && mat instanceof THREE.MeshStandardMaterial) {
          windows.push(mat);
          mat.emissive.set('#ffae55');
        } else addSnow(mat);
      });
    });

    // hai đèn lồng trước mặt tiền (phía cây), lệch sang hai bên
    const half = (Math.max(size.x, size.z) * s) / 2;
    const toCenter = new THREE.Vector3(-spec.x, 0, -spec.z).normalize();
    const side = new THREE.Vector3(toCenter.z, 0, -toCenter.x);
    const lanterns = [-1, 1].map((k) => {
      const p = new THREE.Vector3(spec.x, 0, spec.z).addScaledVector(toCenter, half + 0.9).addScaledVector(side, k * 1.6);
      p.y = heightAt(p.x, p.z);
      return p;
    });
    return { spec, object: outer, windows, lanterns };
  }, [gltf, spec, shadows]);
}

function HouseModel({ url, spec, shadows, onPlaced }: { url: string; spec: HouseSpec; shadows: boolean; onPlaced: (p: Placed) => void }) {
  const placed = useHouseModel(url, spec, shadows);
  useEffect(() => onPlaced(placed), [placed, onPlaced]);
  return <primitive object={placed.object} />;
}

/** Đèn lồng trên cột: 1 draw call cho cột, 1 cho kính phát sáng, quầng sáng bằng Points. */
function Lanterns({ points }: { points: THREE.Vector3[] }) {
  const { solid, glow, halo } = useMemo(() => {
    const b = new GeoBuilder();
    const g = new GeoBuilder();
    const pos = new Float32Array(points.length * 3);
    points.forEach((p, i) => {
      b.base.makeTranslation(p.x, p.y, p.z);
      g.base.makeTranslation(p.x, p.y, p.z);
      b.add(PRIM.cyl6, '#1d1d22', [0, 0.9, 0], [0, 0, 0], [0.09, 1.8, 0.09]);
      b.add(PRIM.box, '#1d1d22', [0, 1.98, 0], [0, 0, 0], [0.34, 0.06, 0.34]);
      b.add(PRIM.cone8, '#1d1d22', [0, 2.38, 0], [0, 0, 0], [0.42, 0.24, 0.42]);
      b.add(PRIM.cone8, '#f2f6fb', [0, 2.44, 0], [0, 0, 0], [0.36, 0.16, 0.36]); // tuyết trên nóc
      g.add(PRIM.box, '#ffffff', [0, 2.13, 0], [0, 0, 0], [0.26, 0.32, 0.26]);
      pos.set([p.x, p.y + 2.13, p.z], i * 3);
    });
    const halo = new THREE.BufferGeometry();
    halo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return { solid: b.build(), glow: g.build(), halo };
  }, [points]);
  const solidMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), []);
  const glowMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a2a18', emissive: '#ffb057', emissiveIntensity: 3 }), []);
  const haloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uI: { value: 1 }, uScale: { value: 800 } },
        vertexShader: `uniform float uScale; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = 2.6 * uScale / max(-mv.z, 0.5); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uI; void main(){ float d = length(gl_PointCoord - 0.5); float a = pow(max(0.0, 1.0 - d * 2.0), 2.2) * uI; gl_FragColor = vec4(vec3(1.0, 0.68, 0.32) * a, a); }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => { solid.dispose(); glow.dispose(); halo.dispose(); solidMat.dispose(); glowMat.dispose(); haloMat.dispose(); }, [solid, glow, halo, solidMat, glowMat, haloMat]);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame((state) => {
    const n = nightAmount();
    glowMat.emissiveIntensity = 0.2 + 3.2 * n;
    haloMat.uniforms.uI.value = 0.55 * n * (0.92 + 0.08 * Math.sin(state.clock.elapsedTime * 7.0));
    haloMat.uniforms.uScale.value = (size.height * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(25)));
  });
  return (
    <group>
      <mesh geometry={solid} material={solidMat} castShadow />
      <mesh geometry={glow} material={glowMat} />
      <points geometry={halo} material={haloMat} frustumCulled={false} />
    </group>
  );
}

/**
 * Làng: dùng model GLB (CC0) nếu có, thiếu file nào thì dựng nhà khung gỗ bằng hình học ở vị trí đó.
 * Nhà đặt xa cây (~23 đơn vị) để người xem tập trung vào cây thông.
 */
export function Village({ count, smokePerHouse, shadows, models }: { count: number; smokePerHouse: number; shadows: boolean; models: Record<string, string> }) {
  const specs = HOUSES.slice(0, count);
  const fallback = specs.filter((h) => !models[h.model]);
  const glb = specs.filter((h) => models[h.model]);

  const { solid, glass, smoke } = useMemo(() => {
    const b = new GeoBuilder();
    const g = new GeoBuilder();
    const smoke: THREE.Vector3[] = [];
    fallback.forEach((h) => buildHouse(b, g, h, smoke));
    return { solid: fallback.length ? b.build() : null, glass: fallback.length ? g.build() : null, smoke };
  }, [fallback.map((h) => h.model).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const solidMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), []);
  const glassMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: GLASS_NIGHT, emissive: '#ffad55', emissiveIntensity: 2.4, roughness: 0.15, metalness: 0.1 }),
    [],
  );
  useEffect(() => () => { solid?.dispose(); glass?.dispose(); solidMat.dispose(); glassMat.dispose(); }, [solid, glass, solidMat, glassMat]);

  // các nhà GLB báo vị trí đèn lồng + vật liệu cửa sổ sau khi nạp
  const placed = useRef(new Map<string, Placed>());
  const lanternPts = useRef<THREE.Vector3[]>([]);
  const windows = useRef<THREE.MeshStandardMaterial[]>([]);
  const [, force] = useReducer((x: number) => x + 1, 0);
  const onPlaced = useMemo(
    () => (p: Placed) => {
      placed.current.set(p.spec.model, p);
      const all = [...placed.current.values()];
      lanternPts.current = all.flatMap((x) => x.lanterns);
      windows.current = all.flatMap((x) => x.windows);
      force();
    },
    [force],
  );

  useFrame(() => {
    const n = nightAmount();
    glassMat.emissiveIntensity = 2.6 * n; // cửa sổ sáng ấm ban đêm, tắt ban ngày
    glassMat.color.copy(GLASS_DAY).lerp(GLASS_NIGHT, n);
    for (const w of windows.current) w.emissiveIntensity = 1.8 * n;
  });

  return (
    <group>
      {solid && <mesh geometry={solid} material={solidMat} castShadow={shadows} receiveShadow={shadows} />}
      {glass && <mesh geometry={glass} material={glassMat} />}
      {glb.map((h) => (
        <HouseModel key={h.model} url={models[h.model]} spec={h} shadows={shadows} onPlaced={onPlaced} />
      ))}
      {lanternPts.current.length > 0 && <Lanterns points={lanternPts.current} />}
      {smoke.length > 0 && <ChimneySmoke origins={smoke} perHouse={smokePerHouse} />}
    </group>
  );
}

