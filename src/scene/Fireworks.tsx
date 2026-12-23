import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { motion } from '../motion';
import { rng } from './treeMath';

const MAX_BURSTS = 8;
const LIFE = 2.6;
const COLORS = ['#ff2d55', '#ffd60a', '#32d7ff', '#bf5af2', '#30d158', '#ff9f0a', '#ff5ce1', '#ffffff'];

/** Pháo hoa bằng hạt GPU: CPU chỉ đặt vị trí, thời điểm, màu cho từng chùm. */
export function Fireworks({ bursts, perBurst }: { bursts: number; perBurst: number }) {
  const n = Math.min(bursts, MAX_BURSTS);
  const geometry = useMemo(() => {
    const rand = rng(2024);
    const total = n * perBurst;
    const pos = new Float32Array(total * 3); // không dùng, chỉ để three biết số đỉnh
    const dir = new Float32Array(total * 3);
    const burst = new Float32Array(total);
    const speed = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const u = rand() * 2 - 1;
      const th = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      dir.set([s * Math.cos(th), u, s * Math.sin(th)], i * 3);
      burst[i] = Math.floor(i / perBurst);
      speed[i] = 1.6 + rand() * 1.6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aBurst', new THREE.BufferAttribute(burst, 1));
    g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    return g;
  }, [n, perBurst]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uPos: { value: Array.from({ length: MAX_BURSTS }, () => new THREE.Vector3()) },
          uStart: { value: new Array(MAX_BURSTS).fill(-100) },
          uColor: { value: Array.from({ length: MAX_BURSTS }, () => new THREE.Color()) },
        },
        vertexShader: /* glsl */ `
          #define MAX_BURSTS ${MAX_BURSTS}
          uniform float uTime, uPixelRatio;
          uniform vec3 uPos[MAX_BURSTS];
          uniform float uStart[MAX_BURSTS];
          uniform vec3 uColor[MAX_BURSTS];
          attribute vec3 aDir;
          attribute float aBurst;
          attribute float aSpeed;
          varying vec3 vColor;
          varying float vA;
          void main() {
            int b = int(aBurst + 0.5);
            float age = uTime - uStart[b];
            if (age < 0.0 || age > ${LIFE.toFixed(1)}) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              vA = 0.0;
              return;
            }
            vec3 p = uPos[b] + aDir * aSpeed * (1.0 - exp(-age * 2.4)) * 2.2;
            p.y -= 0.45 * age * age;
            float life = 1.0 - age / ${LIFE.toFixed(1)};
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float sparkle = 0.6 + 0.4 * sin(uTime * 30.0 + aSpeed * 50.0);
            gl_PointSize = (120.0 + 80.0 * life) * uPixelRatio * mix(1.0, sparkle, 1.0 - life) / max(-mv.z, 0.5);
            gl_Position = projectionMatrix * mv;
            vColor = mix(vec3(1.0, 0.95, 0.85), uColor[b], smoothstep(0.0, 0.35, age)) * 2.2;
            vA = life * life;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float a = smoothstep(0.5, 0.0, d);
            gl_FragColor = vec4(vColor * a, a * vA);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  const dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  const sched = useRef({ next: 0, slot: 0, rand: rng(4242) });

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const u = material.uniforms;
    u.uTime.value = t;
    u.uPixelRatio.value = dpr;
    if (motion.grow <= 0 || motion.day > 0.5) return; // pháo hoa chỉ bắn ban đêm
    const s = sched.current;
    if (t >= s.next) {
      const r = s.rand;
      const i = s.slot % n;
      s.slot++;
      const ang = r() * Math.PI * 2;
      const dist = 12 + r() * 10;
      (u.uPos.value as THREE.Vector3[])[i].set(Math.cos(ang) * dist, 11 + r() * 8, Math.sin(ang) * dist - 4);
      (u.uStart.value as number[])[i] = t;
      (u.uColor.value as THREE.Color[])[i].set(COLORS[Math.floor(r() * COLORS.length)]);
      s.next = t + (motion.celebrate > 0 ? 0.28 + r() * 0.25 : 2.2 + r() * 2.5);
    }
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
