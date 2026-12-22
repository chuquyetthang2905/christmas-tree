import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { motion } from '../motion';
import { radiusAt, rng, scatterPoint, staggered, TREE_H, TREE_Y0 } from './treeMath';

const COLORS = ['#e0115f', '#ffcc00', '#00b4ff', '#9b30ff', '#00d084', '#ff6a00', '#d9d9d9', '#ff4fa3', '#c0c0c0'];

/** Quả châu kim loại: 1 InstancedMesh = 1 draw call cho toàn bộ quả châu. */
export function Ornaments({ count, segments }: { count: number; segments: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);

  const data = useMemo(() => {
    const rand = rng(99);
    return Array.from({ length: count }, (_, i) => {
      const t = 0.04 + Math.pow(rand(), 1.25) * 0.86;
      const th = i * 2.39996 + rand() * 0.4;
      const r = radiusAt(t) * 0.98 + 0.05;
      return {
        target: new THREE.Vector3(Math.cos(th) * r, TREE_Y0 + t * TREE_H - 0.12, Math.sin(th) * r),
        scatter: scatterPoint(rand, 14),
        scale: 0.13 + rand() * 0.11 * (1.2 - t),
        t,
        r: rand(),
        color: new THREE.Color(COLORS[i % COLORS.length]),
      };
    });
  }, [count]);

  const geometry = useMemo(() => new THREE.SphereGeometry(1, segments, Math.max(8, Math.round(segments * 0.66))), [segments]);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.16, envMapIntensity: 1.6 }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    data.forEach((d, i) => m.setColorAt(i, d.color));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [data]);

  const tmp = useMemo(() => ({ o: new THREE.Object3D(), p: new THREE.Vector3() }), []);

  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const time = state.clock.elapsedTime;
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      const g = THREE.MathUtils.smoothstep(motion.grow, d.t * 0.95, d.t * 0.95 + 0.1);
      const s = staggered(motion.scatter, d.r);
      tmp.p.lerpVectors(d.target, d.scatter, s);
      tmp.p.y += Math.sin(time * 0.8 + d.r * 20) * 0.03 + s * Math.sin(time * 0.5 + i) * 0.4;
      tmp.o.position.copy(tmp.p);
      tmp.o.scale.setScalar(d.scale * g);
      tmp.o.updateMatrix();
      m.setMatrixAt(i, tmp.o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />;
}
