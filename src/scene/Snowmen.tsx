import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { GeoBuilder, PRIM } from './geom';
import { heightAt, SNOWMEN } from './world';

type Hat = 'top' | 'beanie' | 'bucket' | 'santa';
interface Variant {
  scale: number;
  scarf: string;
  scarf2: string;
  hat: Hat;
  hatColor: string;
  buttons: string;
  broom?: boolean;
}

/** 4 người tuyết khác nhau: kích thước, khăn, mũ, phụ kiện. */
const VARIANTS: Variant[] = [
  { scale: 1.0, scarf: '#c0182f', scarf2: '#f2f2f2', hat: 'top', hatColor: '#1d1d22', buttons: '#1d1d22', broom: true },
  { scale: 0.82, scarf: '#1f6b46', scarf2: '#e9c84a', hat: 'beanie', hatColor: '#2a59a8', buttons: '#b5122b' },
  { scale: 0.9, scarf: '#6b3fa0', scarf2: '#f3d9ff', hat: 'bucket', hatColor: '#8a5a2b', buttons: '#2d2d2d' },
  { scale: 0.72, scarf: '#e07b1f', scarf2: '#fff1c8', hat: 'santa', hatColor: '#c4162f', buttons: '#1f3f91' },
];

const SNOW = '#f4f8ff';
const SNOW_SHADE = '#e3ebf7';

function bodyGeometry(v: Variant) {
  const b = new GeoBuilder();
  b.add(PRIM.sphereHi, SNOW_SHADE, [0, 0.62, 0], [0, 0, 0], [1.3, 1.15, 1.3]);
  b.add(PRIM.sphereHi, SNOW, [0, 1.55, 0], [0, 0, 0], 0.95);
  b.add(PRIM.sphereHi, SNOW, [0, 2.3, 0], [0, 0, 0], 0.68);
  // khăn quàng + đuôi khăn
  b.add(PRIM.torus, v.scarf, [0, 1.98, 0], [Math.PI / 2, 0, 0], [0.75, 0.75, 0.9]);
  b.add(PRIM.box, v.scarf, [0.18, 1.62, 0.36], [0.25, 0, 0.12], [0.16, 0.55, 0.06]);
  for (let i = 0; i < 3; i++) b.add(PRIM.box, v.scarf2, [0.19 + i * 0.008, 1.48 + i * 0.13, 0.4], [0.25, 0, 0.12], [0.165, 0.035, 0.065]);
  // mắt, mũi cà rốt, miệng than
  for (const x of [-0.13, 0.13]) b.add(PRIM.sphere, '#151515', [x, 2.42, 0.3], [0, 0, 0], 0.075);
  b.add(PRIM.cone8, '#ee7a1c', [0, 2.3, 0.5], [Math.PI / 2, 0, 0], [0.1, 0.38, 0.1]);
  for (let i = 0; i < 5; i++) {
    const a = -0.6 + i * 0.3;
    b.add(PRIM.sphere, '#2a2a2a', [Math.sin(a) * 0.2, 2.17 - Math.cos(a) * 0.04, 0.29], [0, 0, 0], 0.045);
  }
  for (let i = 0; i < 3; i++) b.add(PRIM.sphere, v.buttons, [0, 1.8 - i * 0.24, 0.46 - i * 0.015], [0, 0, 0], 0.08);
  // mũ
  if (v.hat === 'top') {
    b.add(PRIM.cyl, v.hatColor, [0, 2.62, 0], [0, 0, 0.08], [0.75, 0.05, 0.75]);
    b.add(PRIM.cyl, v.hatColor, [0.02, 2.88, 0], [0, 0, 0.08], [0.48, 0.5, 0.48]);
    b.add(PRIM.cyl, '#b3122b', [0.01, 2.7, 0], [0, 0, 0.08], [0.5, 0.09, 0.5]);
    b.add(PRIM.sphere, '#2e6b3c', [0.22, 2.72, 0.12], [0, 0, 0], 0.09);
  } else if (v.hat === 'beanie') {
    b.add(PRIM.sphereHi, v.hatColor, [0, 2.55, 0], [0, 0, 0], [0.66, 0.5, 0.66]);
    b.add(PRIM.torus, '#f2f2f2', [0, 2.5, 0], [Math.PI / 2, 0, 0], [0.62, 0.62, 0.5]);
    b.add(PRIM.sphere, '#f2f2f2', [0, 2.85, 0], [0, 0, 0], 0.2);
  } else if (v.hat === 'bucket') {
    b.add(PRIM.cyl, v.hatColor, [0, 2.75, 0], [0.12, 0, 0], [0.5, 0.42, 0.5]);
    b.add(PRIM.cyl, '#6d4520', [0, 2.58, 0], [0.12, 0, 0], [0.6, 0.06, 0.6]);
  } else {
    b.add(PRIM.cone, v.hatColor, [0.08, 2.88, 0], [0, 0, -0.45], [0.6, 0.75, 0.6]);
    b.add(PRIM.torus, '#f7f7f7', [0, 2.57, 0], [Math.PI / 2, 0, 0], [0.62, 0.62, 0.7]);
    b.add(PRIM.sphere, '#f7f7f7', [0.38, 3.1, 0], [0, 0, 0], 0.16);
  }
  // cánh tay trái cố định (cành cây)
  b.beam([-0.42, 1.7, 0], [-1.05, 2.05, 0.05], 0.06, '#5b3a22');
  b.beam([-0.85, 1.95, 0.04], [-1.0, 2.25, 0.08], 0.04, '#5b3a22');
  if (v.broom) {
    b.beam([-0.95, 0.05, 0.25], [-1.0, 2.3, 0.15], 0.07, '#8a5a2b');
    b.add(PRIM.cone8, '#c9a35a', [-0.95, 0.2, 0.25], [0, 0, 0], [0.35, 0.5, 0.35]);
  }
  // ụ tuyết dưới chân
  b.add(PRIM.cyl, SNOW_SHADE, [0, 0.03, 0], [0, 0, 0], [1.7, 0.12, 1.7]);
  return b.build();
}

/** Tay phải: xoay quanh vai để vẫy. */
function armGeometry() {
  const b = new GeoBuilder();
  b.beam([0, 0, 0], [0.7, 0.3, 0], 0.06, '#5b3a22');
  b.beam([0.5, 0.22, 0], [0.62, 0.5, 0.02], 0.04, '#5b3a22');
  b.beam([0.62, 0.27, 0], [0.88, 0.36, 0], 0.035, '#5b3a22');
  b.add(PRIM.sphere, '#c0182f', [0.75, 0.33, 0], [0, 0, 0], [0.2, 0.16, 0.16]);
  return b.build();
}

interface State {
  wave: number; // thời gian còn lại của lượt vẫy
  nextWave: number;
  jump: number; // thời gian nhảy (−1 = không nhảy)
}

export function Snowmen({ count, shadows }: { count: number; shadows: boolean }) {
  const list = SNOWMEN.slice(0, count);
  const bodies = useMemo(() => VARIANTS.map(bodyGeometry), []);
  const arm = useMemo(armGeometry, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), []);
  useEffect(
    () => () => {
      bodies.forEach((g) => g.dispose());
      arm.dispose();
      mat.dispose();
    },
    [bodies, arm, mat],
  );

  const groups = useRef<(THREE.Group | null)[]>([]);
  const arms = useRef<(THREE.Group | null)[]>([]);
  const states = useMemo<State[]>(() => list.map((_, i) => ({ wave: 0, nextWave: 2 + i * 2.7, jump: -1 })), [list.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const t = state.clock.elapsedTime;
    for (let i = 0; i < list.length; i++) {
      const g = groups.current[i];
      const a = arms.current[i];
      const s = states[i];
      if (!g || !a) continue;
      const sc = VARIANTS[i % VARIANTS.length].scale;
      // thỉnh thoảng vẫy tay
      s.nextWave -= dt;
      if (s.nextWave <= 0 && s.wave <= 0) {
        s.wave = 2.4;
        s.nextWave = 6 + ((i * 3.7 + t) % 7);
      }
      let armZ = -0.15 + Math.sin(t * 0.8 + i) * 0.05;
      if (s.wave > 0) {
        s.wave -= dt;
        const k = Math.min(1, s.wave / 0.4, (2.4 - s.wave) / 0.4);
        armZ = THREE.MathUtils.lerp(armZ, 0.75 + Math.sin(t * 11) * 0.4, Math.max(0, k));
      }
      a.rotation.z = armZ;
      // nhảy khi bấm: nén → bật lên → tiếp đất nảy nhẹ
      let y = 0;
      let sy = 1;
      if (s.jump >= 0) {
        s.jump += dt;
        const j = s.jump;
        if (j < 0.15) sy = 1 - (j / 0.15) * 0.22;
        else if (j < 0.75) {
          const p = (j - 0.15) / 0.6;
          y = 4 * p * (1 - p) * 1.3;
          sy = 1 + Math.sin(p * Math.PI) * 0.1;
        } else if (j < 1.05) sy = 1 - Math.sin(((j - 0.75) / 0.3) * Math.PI) * 0.15;
        else s.jump = -1;
      }
      g.position.y = heightAt(SNOWMEN[i].x, SNOWMEN[i].z) + y * sc;
      g.scale.set(sc * (2 - sy) ** 0.5, sc * sy, sc * (2 - sy) ** 0.5);
      g.rotation.z = Math.sin(t * 1.3 + i * 2) * 0.02;
    }
  });

  const onClick = (i: number) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const s = states[i];
    if (s.jump < 0) s.jump = 0;
    s.wave = 2.4;
  };

  return (
    <group>
      {list.map((p, i) => (
        <group
          key={i}
          ref={(el) => { groups.current[i] = el; }}
          position={[p.x, heightAt(p.x, p.z), p.z]}
          rotation={[0, p.rot, 0]}
          onClick={onClick(i)}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <mesh geometry={bodies[i % bodies.length]} material={mat} castShadow={shadows} />
          <group ref={(el) => { arms.current[i] = el; }} position={[0.42, 1.7, 0]}>
            <mesh geometry={arm} material={mat} castShadow={shadows} />
          </group>
        </group>
      ))}
    </group>
  );
}
