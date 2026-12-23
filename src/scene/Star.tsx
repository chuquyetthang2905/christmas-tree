import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Billboard } from '@react-three/drei';
import * as THREE from 'three';
import { motion, nightAmount } from '../motion';
import { STAR_Y } from './treeMath';

function starGeometry() {
  const shape = new THREE.Shape();
  const P = 5;
  for (let i = 0; i < P * 2; i++) {
    const r = i % 2 === 0 ? 0.75 : 0.32;
    const a = (i / (P * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 3 });
  g.center();
  return g;
}

/** Ngôi sao đỉnh cây kèm hào quang và tia sáng xoay (shader). */
export function Star({ light }: { light: boolean }) {
  const group = useRef<THREE.Group>(null);
  const star = useRef<THREE.Mesh>(null);
  const lamp = useRef<THREE.PointLight>(null);
  const geometry = useMemo(starGeometry, []);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#ffd76a', emissive: '#ffb300', emissiveIntensity: 2.6, metalness: 0.9, roughness: 0.22 }),
    [],
  );
  const halo = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uI: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uI;
          varying vec2 vUv;
          void main() {
            vec2 c = vUv - 0.5;
            float d = length(c);
            float a = atan(c.y, c.x);
            float glow = 0.035 / (d + 0.015) - 0.07;
            float rays = pow(abs(sin(a * 4.0 + uTime * 0.35)), 30.0) * 0.9 + pow(abs(sin(a * 7.0 - uTime * 0.2)), 40.0) * 0.5;
            rays *= smoothstep(0.5, 0.02, d);
            float v = max(glow, 0.0) + rays;
            vec3 col = mix(vec3(1.0, 0.75, 0.3), vec3(1.0, 0.97, 0.85), smoothstep(0.2, 0.0, d));
            gl_FragColor = vec4(col * v * uI, v * uI);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); halo.dispose(); }, [geometry, material, halo]);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const g = THREE.MathUtils.smoothstep(motion.grow, 0.9, 1.02);
    const pulse = 1 + Math.sin(t * 2.2) * 0.06;
    if (group.current) {
      group.current.scale.setScalar(Math.max(0.0001, g * pulse));
      group.current.position.y = STAR_Y + motion.scatter * 3 + Math.sin(t * 1.2) * 0.06;
    }
    if (star.current) star.current.rotation.y += dt * 0.8;
    const night = nightAmount();
    material.emissiveIntensity = 0.25 + night * 2.6;
    halo.uniforms.uTime.value = t;
    halo.uniforms.uI.value = g * night * (0.75 + Math.sin(t * 1.5) * 0.08);
    if (lamp.current) lamp.current.intensity = 14 * night * g;
  });

  return (
    <group ref={group} position={[0, STAR_Y, 0]}>
      <mesh ref={star} geometry={geometry} material={material} />
      <Billboard>
        <mesh material={halo} renderOrder={10}>
          <planeGeometry args={[7, 7]} />
        </mesh>
      </Billboard>
      {light && <pointLight ref={lamp} color="#ffcf6b" intensity={14} distance={14} decay={2} />}
    </group>
  );
}
