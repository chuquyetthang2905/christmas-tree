import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { dayAmount, nightAmount } from '../motion';
import { GeoBuilder, PRIM } from './geom';
import { rng } from './treeMath';

/**
 * Ban đêm: đèn trời (đèn lồng giấy) từ từ bay lên khắp làng, trôi theo gió, mờ dần trên cao rồi bay lại từ đầu.
 * Ban ngày: khinh khí cầu nhiều màu lơ lửng ở xa, cao hơn đường bay của xe tuần lộc.
 * Toàn bộ chuyển động của đèn trời tính trong vertex shader (không tốn CPU mỗi frame).
 */

const LIFE = 70; // giây cho một vòng bay
const RISE = 52; // độ cao tối đa

/** GLSL dùng chung: vị trí đèn trời theo thời gian. */
const LANTERN_PATH = /* glsl */ `
  uniform float uTime;
  vec3 lanternPos(vec3 start, float seed, out float fade) {
    float age = fract(uTime / ${LIFE.toFixed(1)} + seed);
    float rise = age * ${RISE.toFixed(1)} * (0.8 + 0.4 * fract(seed * 7.3));
    vec3 p = start;
    p.y += rise;
    p.x += age * 18.0 + sin(uTime * 0.35 + seed * 30.0) * 0.8; // gió nhẹ thổi về một hướng + đung đưa
    p.z += age * 6.0 + cos(uTime * 0.3 + seed * 20.0) * 0.8;
    fade = smoothstep(0.0, 0.04, age) * (1.0 - smoothstep(0.62, 1.0, age));
    return p;
  }
`;

function SkyLanterns({ count }: { count: number }) {
  const data = useMemo(() => {
    const rand = rng(2024);
    const start = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      // xuất phát quanh làng và hồ, tránh thân cây
      const a = rand() * Math.PI * 2;
      const r = 13 + rand() * 18;
      start.set([Math.cos(a) * r, 4 + rand() * 3, Math.sin(a) * r], i * 3);
      seed[i] = rand();
    }
    return { start, seed };
  }, [count]);

  const lantern = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.34, 0.24, 0.66, 10, 1, false);
    g.setAttribute('aStart', new THREE.InstancedBufferAttribute(data.start, 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(data.seed, 1));
    return g;
  }, [data]);

  const lanternMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uNight: { value: 1 } },
        vertexShader: /* glsl */ `
          ${LANTERN_PATH}
          uniform float uNight;
          attribute vec3 aStart;
          attribute float aSeed;
          varying vec2 vUv;
          varying float vFade;
          varying float vSeed;
          void main() {
            float fade;
            vec3 c = lanternPos(aStart, aSeed, fade);
            vFade = fade * uNight;
            vUv = uv;
            vSeed = aSeed;
            float tilt = sin(uTime * 0.8 + aSeed * 50.0) * 0.08;
            vec3 p = position * max(vFade, 0.001);
            p.x += p.y * tilt;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(c + p, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          varying vec2 vUv;
          varying float vFade;
          varying float vSeed;
          void main() {
            if (vFade < 0.01) discard;
            // giấy sáng từ ngọn lửa phía dưới: đáy sáng hơn, có nếp gấp dọc
            float flame = 0.85 + 0.15 * sin(uTime * 12.0 + vSeed * 40.0);
            float grad = mix(1.0, 0.45, vUv.y);
            float ribs = 0.88 + 0.12 * abs(sin(vUv.x * 3.14159 * 8.0));
            vec3 paper = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.78, 0.4), grad);
            gl_FragColor = vec4(paper * grad * ribs * flame * 2.4 * vFade, 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  );

  // quầng sáng quanh mỗi đèn (Points cộng sáng)
  const halo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aStart', new THREE.BufferAttribute(data.start, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(data.seed, 1));
    return g;
  }, [data, count]);
  const haloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uNight: { value: 1 }, uProj: { value: 800 } },
        vertexShader: /* glsl */ `
          ${LANTERN_PATH}
          uniform float uNight, uProj;
          attribute vec3 aStart;
          attribute float aSeed;
          varying float vA;
          void main() {
            float fade;
            vec3 c = lanternPos(aStart, aSeed, fade);
            vA = fade * uNight * (0.85 + 0.15 * sin(uTime * 9.0 + aSeed * 60.0));
            vec4 mv = modelViewMatrix * vec4(c, 1.0);
            gl_PointSize = 2.4 * uProj / max(-mv.z, 0.5);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = pow(max(0.0, 1.0 - d * 2.0), 2.0) * vA * 0.55;
            gl_FragColor = vec4(vec3(1.0, 0.6, 0.25) * a, a);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => { lantern.dispose(); lanternMat.dispose(); halo.dispose(); haloMat.dispose(); }, [lantern, lanternMat, halo, haloMat]);

  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    // vị trí thật nằm trong shader; ma trận instance chỉ là đơn vị
    const m = mesh.current;
    if (!m) return;
    const id = new THREE.Matrix4();
    for (let i = 0; i < count; i++) m.setMatrixAt(i, id);
    m.instanceMatrix.needsUpdate = true;
  }, [count]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const n = nightAmount();
    lanternMat.uniforms.uTime.value = t;
    lanternMat.uniforms.uNight.value = n;
    haloMat.uniforms.uTime.value = t;
    haloMat.uniforms.uNight.value = n;
    haloMat.uniforms.uProj.value = (size.height * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(25)));
    if (mesh.current) mesh.current.visible = n > 0.01;
  });

  return (
    <group>
      <instancedMesh ref={mesh} args={[lantern, lanternMat, count]} frustumCulled={false} />
      <points geometry={halo} material={haloMat} frustumCulled={false} />
    </group>
  );
}

// ---------- Khinh khí cầu ----------
const BALLOON_COLORS: [string, string][] = [
  ['#e53935', '#fdd835'],
  ['#1e88e5', '#ffffff'],
  ['#8e24aa', '#ff7043'],
  ['#43a047', '#fff176'],
  ['#f4511e', '#3949ab'],
];

function balloonGeometry(c1: string, c2: string) {
  // biên dạng quả bóng (xoay quanh trục Y)
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const y = -1.6 + t * 4.2;
    const r = t < 0.62 ? 0.45 + Math.sin((t / 0.62) * Math.PI * 0.5) * 1.55 : 2.0 * Math.cos(((t - 0.62) / 0.38) * Math.PI * 0.5) + 0.02;
    prof.push(new THREE.Vector2(Math.max(r, 0.02), y));
  }
  const b = new GeoBuilder();
  const gores = 12;
  for (let k = 0; k < gores; k++) {
    const g = new THREE.LatheGeometry(prof, 3, (k / gores) * Math.PI * 2, (Math.PI * 2) / gores);
    b.add(g, k % 2 ? c1 : c2);
    g.dispose();
  }
  // giỏ mây + viền + dây treo
  b.add(PRIM.box, '#8d6e45', [0, -2.75, 0], [0, 0, 0], [0.75, 0.55, 0.75]);
  b.add(PRIM.box, '#5d4430', [0, -2.47, 0], [0, 0, 0], [0.82, 0.08, 0.82]);
  for (const [x, z] of [[0.34, 0.34], [-0.34, 0.34], [0.34, -0.34], [-0.34, -0.34]]) b.beam([x, -2.45, z], [x * 1.25, -1.55, z * 1.25], 0.03, '#4a3a2a');
  return b.build();
}

function Balloons() {
  const specs = useMemo(() => {
    const rand = rng(77);
    return BALLOON_COLORS.map((c, i) => ({
      geo: balloonGeometry(c[0], c[1]),
      r: 34 + rand() * 18,
      a0: (i / BALLOON_COLORS.length) * Math.PI * 2 + rand(),
      y: 24 + rand() * 13,
      speed: (0.012 + rand() * 0.01) * (rand() < 0.5 ? 1 : -1),
      phase: rand() * 10,
      scale: 1.3 + rand() * 0.6,
    }));
  }, []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true }), []);
  const flameMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), []);
  const flameGeo = useMemo(() => new THREE.ConeGeometry(0.16, 0.6, 8), []);
  useEffect(
    () => () => {
      specs.forEach((s) => s.geo.dispose());
      material.dispose();
      flameMat.dispose();
      flameGeo.dispose();
    },
    [specs, material, flameMat, flameGeo],
  );
  const groups = useRef<(THREE.Group | null)[]>([]);
  const flames = useRef<(THREE.Mesh | null)[]>([]);
  const root = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const d = dayAmount();
    material.opacity = d;
    material.depthWrite = d > 0.95;
    if (root.current) root.current.visible = d > 0.01;
    specs.forEach((s, i) => {
      const g = groups.current[i];
      if (!g) return;
      const a = s.a0 + t * s.speed;
      // khi đêm xuống thì bay cao dần và mờ đi
      g.position.set(Math.cos(a) * s.r, s.y + Math.sin(t * 0.25 + s.phase) * 1.2 + (1 - d) * 10, Math.sin(a) * s.r);
      g.rotation.y = t * 0.05 + s.phase;
      g.rotation.z = Math.sin(t * 0.4 + s.phase) * 0.03;
      const f = flames.current[i];
      if (f) {
        const burst = Math.max(0, Math.sin(t * 0.7 + s.phase * 3)) ** 8; // thỉnh thoảng phụt lửa
        f.scale.set(1, 0.6 + burst * 1.4 + Math.sin(t * 20 + i) * 0.1, 1);
        (f.material as THREE.MeshBasicMaterial).opacity = d * (0.55 + burst * 0.45);
      }
    });
  });

  return (
    <group ref={root}>
      {specs.map((s, i) => (
        <group key={i} ref={(el) => { groups.current[i] = el; }} scale={s.scale}>
          <mesh geometry={s.geo} material={material} />
          <mesh ref={(el) => { flames.current[i] = el; }} geometry={flameGeo} material={flameMat} position={[0, -2.05, 0]} />
        </group>
      ))}
    </group>
  );
}

export function SkyFloaters({ lanterns }: { lanterns: number }) {
  return (
    <group>
      <SkyLanterns count={lanterns} />
      <Balloons />
    </group>
  );
}
