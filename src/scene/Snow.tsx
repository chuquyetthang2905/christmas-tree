import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { rng } from './treeMath';

/** Tuyết rơi: toàn bộ chuyển động tính trong vertex shader, CPU không phải cập nhật. */
export function Snow({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const rand = rng(31);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos.set([(rand() - 0.5) * 50, rand() * 26, (rand() - 0.5) * 50], i * 3);
      seed[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    return g;
  }, [count]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
        vertexShader: /* glsl */ `
          uniform float uTime, uPixelRatio;
          attribute float aSeed;
          varying float vA;
          void main() {
            vec3 p = position;
            float speed = 0.5 + aSeed * 0.9;
            p.y = mod(p.y - uTime * speed, 26.0) - 0.5;
            p.x += sin(uTime * 0.6 + aSeed * 30.0) * 0.7 + uTime * 0.15 * (aSeed - 0.3);
            p.x = mod(p.x + 25.0, 50.0) - 25.0;
            p.z += cos(uTime * 0.45 + aSeed * 17.0) * 0.6;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = (40.0 + aSeed * 70.0) * uPixelRatio / max(-mv.z, 0.5);
            gl_Position = projectionMatrix * mv;
            vA = smoothstep(-0.5, 1.5, p.y) * (0.45 + aSeed * 0.5);
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            gl_FragColor = vec4(vec3(0.92, 0.96, 1.0), smoothstep(0.5, 0.1, d) * vA);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    [],
  );
  const dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uPixelRatio.value = dpr;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
