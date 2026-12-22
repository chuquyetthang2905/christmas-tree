import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { motion } from '../motion';
import { makeGlowMaterial } from './glowMaterial';
import { PALETTE, radiusAt, rng, sampleT, scatterPoint, TREE_H, TREE_Y0 } from './treeMath';

/** Tán cây: hàng chục nghìn hạt, xoắn ốc nhiều nhánh màu cầu vồng trên nền xanh ngọc. */
export function TreeParticles({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const rand = rng(1225);
    const pos = new Float32Array(count * 3);
    const sca = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    const tt = new Float32Array(count);
    const arms = 9;
    const turns = 6.5;
    const c = new THREE.Color();
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const t = sampleT(rand()) * 0.98;
      const kind = rand();
      let x: number, z: number;
      if (kind < 0.5) {
        // nhánh xoắn ốc
        const a = i % arms;
        const th = t * turns * Math.PI * 2 + (a / arms) * Math.PI * 2 + (rand() - 0.5) * 0.35;
        const r = radiusAt(t) * (0.82 + rand() * 0.22);
        x = Math.cos(th) * r;
        z = Math.sin(th) * r;
        c.setHSL((a / arms + t * 0.35) % 1, 0.95, 0.58 + rand() * 0.1);
      } else {
        // khối lá, dày ở lớp ngoài
        const th = rand() * Math.PI * 2;
        const r = radiusAt(t) * (0.45 + 0.55 * Math.sqrt(rand()));
        x = Math.cos(th) * r;
        z = Math.sin(th) * r;
        const s = rand();
        if (s < 0.03) c.set('#fff3c4');
        else if (s < 0.16) c.set(PALETTE[Math.floor(rand() * PALETTE.length)]);
        else c.setHSL(0.36 + rand() * 0.1, 0.85, 0.28 + rand() * 0.25);
      }
      pos.set([x, TREE_Y0 + t * TREE_H, z], i * 3);
      scatterPoint(rand, 15, v);
      sca.set([v.x, v.y, v.z], i * 3);
      col.set([c.r, c.g, c.b], i * 3);
      rnd[i] = rand();
      tt[i] = t;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aScatter', new THREE.BufferAttribute(sca, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    g.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 25);
    return g;
  }, [count]);

  const material = useMemo(() => makeGlowMaterial({ size: 170, twinkle: 0.35, brightness: 0.42 }), []);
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
