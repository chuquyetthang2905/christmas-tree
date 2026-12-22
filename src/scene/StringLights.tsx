import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { motion } from '../motion';
import { makeGlowMaterial } from './glowMaterial';
import { rng, scatterPoint, spiralPoint } from './treeMath';

const BULBS = ['#ff2d55', '#ffd60a', '#32d7ff', '#bf5af2', '#30d158', '#ff9f0a', '#ffffff'];

/** Dây đèn nhấp nháy: 3 vòng xoắn bóng đèn đổi màu. */
export function StringLights({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const rand = rng(777);
    const strands = 3;
    const per = Math.floor(count / strands);
    const n = per * strands;
    const pos = new Float32Array(n * 3);
    const sca = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const rnd = new Float32Array(n);
    const tt = new Float32Array(n);
    const v = new THREE.Vector3();
    const c = new THREE.Color();
    let k = 0;
    for (let s = 0; s < strands; s++) {
      for (let i = 0; i < per; i++, k++) {
        const t = 0.03 + (i / per) * 0.9;
        spiralPoint(t, 5 + s * 0.6, (s / strands) * Math.PI * 2, 0.12, v);
        // võng nhẹ giữa các điểm treo
        v.y -= Math.abs(Math.sin(i * 0.9)) * 0.12;
        pos.set([v.x, v.y, v.z], k * 3);
        scatterPoint(rand, 16, v);
        sca.set([v.x, v.y, v.z], k * 3);
        c.set(BULBS[(i + s * 2) % BULBS.length]);
        col.set([c.r, c.g, c.b], k * 3);
        rnd[k] = rand();
        tt[k] = t;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aScatter', new THREE.BufferAttribute(sca, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    g.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
    return g;
  }, [count]);

  const material = useMemo(() => makeGlowMaterial({ size: 900, twinkle: 0.95, brightness: 1.6 }), []);
  const dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((state) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uGrow.value = motion.grow;
    u.uScatter.value = motion.scatter;
    u.uPixelRatio.value = dpr;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
