import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { GeoBuilder, PRIM } from './geom';
import { rng } from './treeMath';
import { fbm, heightAt, HOUSES, LAKE, ridged, vnoise } from './world';

const SNOW_HI = new THREE.Color('#f4f7fc');
const SNOW_LO = new THREE.Color('#cdd9ea');
const ROCK = new THREE.Color('#566377');
const ROCK_DARK = new THREE.Color('#3b4556');
const ICE = new THREE.Color('#a9cde6');

// ---------- Mặt đất cao nguyên tuyết ----------
function Ground({ segments, shadows }: { segments: number; shadows: boolean }) {
  const geometry = useMemo(() => {
    const size = 190;
    const g = new THREE.PlaneGeometry(size, size, segments, segments);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = heightAt(x, z);
      pos.setY(i, y);
      // tuyết hơi xanh ở chỗ trũng, trắng ở chỗ cao; đá lộ ra trên sườn dốc xa
      const n = fbm(x * 0.15, z * 0.15, 2);
      c.copy(SNOW_LO).lerp(SNOW_HI, THREE.MathUtils.clamp(0.55 + y * 0.12 + n * 0.3, 0, 1));
      const r = Math.hypot(x, z);
      if (r > 40) {
        const slope = Math.abs(heightAt(x + 1, z) - y) + Math.abs(heightAt(x, z + 1) - y);
        c.lerp(ROCK, THREE.MathUtils.clamp((slope - 0.9) * 0.8, 0, 0.7));
      }
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }, [segments]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 }), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <mesh geometry={geometry} material={material} receiveShadow={shadows} />;
}

// ---------- Hồ băng ----------
function Lake({ reflector }: { reflector: boolean }) {
  return (
    <group position={[LAKE.x, LAKE.y + 0.08, LAKE.z]}>
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[LAKE.r + 0.6, 48]} />
        {reflector ? (
          <MeshReflectorMaterial
            resolution={256}
            mirror={0.35}
            mixStrength={1.6}
            mixBlur={0.9}
            blur={[220, 80]}
            roughness={0.35}
            metalness={0.1}
            color="#9fc3dc"
            depthScale={0}
          />
        ) : (
          <meshStandardMaterial color="#a8cbe2" roughness={0.12} metalness={0.25} envMapIntensity={1.3} />
        )}
      </mesh>
      {/* vết nứt / vân băng mờ */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.01}>
        <ringGeometry args={[LAKE.r - 0.2, LAKE.r + 0.9, 48]} />
        <meshStandardMaterial color="#e8f1fa" roughness={0.9} transparent opacity={0.85} />
      </mesh>
    </group>
  );
}

// ---------- Dãy núi tuyết 360°, nhiều lớp ----------
function buildMountainRing(radius: number, depth: number, height: number, seed: number, segs: number) {
  const rows = 6;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    const v = j / rows;
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * Math.PI * 2;
      const cx = Math.cos(th);
      const sz = Math.sin(th);
      // đường sống núi theo góc: lặp kín vì lấy mẫu trên vòng tròn
      const ridge = ridged(cx * 2.2 + seed, sz * 2.2 - seed, 4);
      const peak = 0.3 + 0.7 * Math.pow(ridge, 1.4);
      const profile = Math.pow(Math.sin(Math.PI * Math.min(1, v * 1.25)), 0.75);
      const jag = fbm(cx * 9 + seed * 2, sz * 9 + v * 3, 3) * 0.12;
      const y = -4 + height * peak * profile * (1 + jag) + (v > 0.85 ? -height * 0.2 : 0);
      const rr = radius + v * depth + fbm(cx * 3 + seed, sz * 3, 2) * depth * 0.25;
      pos.push(cx * rr, y, sz * rr);
      const hf = (y + 4) / height;
      const snowLine = 0.42 + vnoise(cx * 6 + seed, sz * 6) * 0.12;
      if (hf > snowLine) c.copy(SNOW_LO).lerp(SNOW_HI, Math.min(1, (hf - snowLine) * 3));
      else if (hf > snowLine - 0.07) c.copy(ICE);
      else c.copy(ROCK_DARK).lerp(ROCK, hf / snowLine);
      col.push(c.r, c.g, c.b);
    }
  }
  const w = segs + 1;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * w + i;
      const b = a + 1;
      const c2 = a + w;
      const d = c2 + 1;
      idx.push(a, b, c2, b, d, c2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function Mountains({ segments }: { segments: number }) {
  const geometry = useMemo(() => {
    // gộp 3 lớp: gần (thấp), giữa, xa (cao) => 1 draw call; sương mù tạo chiều sâu
    const layers = [
      buildMountainRing(76, 18, 20, 1.7, segments),
      buildMountainRing(102, 22, 32, 4.3, Math.round(segments * 0.8)),
      buildMountainRing(138, 30, 48, 8.1, Math.round(segments * 0.7)),
    ];
    // giữ màu theo đỉnh của từng lớp nên gộp trực tiếp các buffer
    const merged = new THREE.BufferGeometry();
    const all = layers.map((l) => l.toNonIndexed());
    let n = 0;
    for (const l of all) n += l.attributes.position.count;
    const P = new Float32Array(n * 3);
    const C = new Float32Array(n * 3);
    let o = 0;
    for (const l of all) {
      P.set(l.attributes.position.array as Float32Array, o * 3);
      C.set(l.attributes.color.array as Float32Array, o * 3);
      o += l.attributes.position.count;
      l.dispose();
    }
    layers.forEach((l) => l.dispose());
    merged.setAttribute('position', new THREE.BufferAttribute(P, 3));
    merged.setAttribute('color', new THREE.BufferAttribute(C, 3));
    merged.computeVertexNormals();
    return merged;
  }, [segments]);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

// ---------- Cột băng ----------
function IceSpikes({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => new THREE.ConeGeometry(0.5, 1, 5), []);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#bfe3fb', roughness: 0.08, metalness: 0.05, emissive: '#2a5a80', emissiveIntensity: 0.15, flatShading: true }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const rand = rng(515);
    const o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      let x: number, z: number, s: number;
      if (i < count * 0.3) {
        // quanh bờ hồ
        const a = rand() * Math.PI * 2;
        const r = LAKE.r + 0.6 + rand() * 1.2;
        x = LAKE.x + Math.cos(a) * r;
        z = LAKE.z + Math.sin(a) * r;
        s = 0.4 + rand() * 0.9;
      } else {
        // cụm dưới chân núi
        const cluster = Math.floor(rand() * 7);
        const a = (cluster / 7) * Math.PI * 2 + (rand() - 0.5) * 0.25;
        const r = 58 + rand() * 12;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
        s = 1.5 + rand() * 3.5;
      }
      o.position.set(x, heightAt(x, z) - 0.2, z);
      o.rotation.set((rand() - 0.5) * 0.35, rand() * Math.PI, (rand() - 0.5) * 0.35);
      o.scale.set(s * 0.35, s * (1.6 + rand()), s * 0.35);
      o.position.y += o.scale.y * 0.45;
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [count]);
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />;
}

// ---------- Rừng thông nhỏ (InstancedMesh + LOD: gần chi tiết, xa đơn giản) ----------
function pineGeometry(detailed: boolean) {
  const b = new GeoBuilder();
  if (detailed) {
    b.add(PRIM.cyl6, '#4a3020', [0, 0.25, 0], [0, 0, 0], [0.18, 0.5, 0.18]);
    const layers: [number, number, number][] = [
      [0.55, 1.1, 0.95],
      [1.15, 0.95, 0.78],
      [1.7, 0.8, 0.58],
      [2.2, 0.62, 0.38],
    ];
    for (const [y, h, r] of layers) {
      b.add(PRIM.cone8, '#1d4529', [0, y, 0], [0, 0, 0], [r * 2, h, r * 2]);
      b.add(PRIM.cone8, '#e9eff7', [0, y + h * 0.28, 0], [0, 0.4, 0], [r * 1.25, h * 0.45, r * 1.25]);
    }
  } else {
    b.add(PRIM.cone8, '#1d4529', [0, 1.3, 0], [0, 0, 0], [1.6, 2.6, 1.6]);
    b.add(PRIM.cone8, '#e9eff7', [0, 2.05, 0], [0, 0, 0], [0.8, 1.1, 0.8]);
  }
  return b.build();
}

function Forest({ count, shadows }: { count: number; shadows: boolean }) {
  const nearRef = useRef<THREE.InstancedMesh>(null);
  const farRef = useRef<THREE.InstancedMesh>(null);
  const nearGeo = useMemo(() => pineGeometry(true), []);
  const farGeo = useMemo(() => pineGeometry(false), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), []);
  useEffect(() => () => { nearGeo.dispose(); farGeo.dispose(); material.dispose(); }, [nearGeo, farGeo, material]);

  const { near, far } = useMemo(() => {
    const rand = rng(888);
    const near: THREE.Matrix4[] = [];
    const far: THREE.Matrix4[] = [];
    const o = new THREE.Object3D();
    let guard = 0;
    while (near.length + far.length < count && guard++ < count * 20) {
      const a = rand() * Math.PI * 2;
      const r = 30 + Math.pow(rand(), 0.8) * 34;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r + 4) continue;
      if (HOUSES.some((h) => Math.hypot(x - h.x, z - h.z) < 9)) continue;
      // cụm rừng: dùng nhiễu để có khoảng trống tự nhiên
      if (vnoise(x * 0.08, z * 0.08) < -0.15) continue;
      const s = 0.9 + rand() * 1.3;
      o.position.set(x, heightAt(x, z) - 0.1, z);
      o.rotation.set(0, rand() * Math.PI * 2, 0);
      o.scale.set(s, s * (0.9 + rand() * 0.4), s);
      o.updateMatrix();
      (r < 40 ? near : far).push(o.matrix.clone());
    }
    return { near, far };
  }, [count]);

  useLayoutEffect(() => {
    near.forEach((m, i) => nearRef.current?.setMatrixAt(i, m));
    far.forEach((m, i) => farRef.current?.setMatrixAt(i, m));
    if (nearRef.current) nearRef.current.instanceMatrix.needsUpdate = true;
    if (farRef.current) farRef.current.instanceMatrix.needsUpdate = true;
  }, [near, far]);

  return (
    <>
      <instancedMesh ref={nearRef} args={[nearGeo, material, Math.max(1, near.length)]} castShadow={shadows} frustumCulled={false} />
      <instancedMesh ref={farRef} args={[farGeo, material, Math.max(1, far.length)]} frustumCulled={false} />
    </>
  );
}

export function Terrain({ segments, mountainSegments, forest, iceSpikes, reflector, shadows }: {
  segments: number; mountainSegments: number; forest: number; iceSpikes: number; reflector: boolean; shadows: boolean;
}) {
  return (
    <group>
      <Ground segments={segments} shadows={shadows} />
      <Lake reflector={reflector} />
      <Mountains segments={mountainSegments} />
      <IceSpikes count={iceSpikes} />
      <Forest count={forest} shadows={shadows} />
    </group>
  );
}
