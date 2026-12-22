import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { motion } from '../motion';
import { spiralPoint } from './treeMath';

function makeRibbon(phase: number, turns: number, segments: number) {
  const pts: THREE.Vector3[] = [];
  const N = 220;
  for (let i = 0; i <= N; i++) pts.push(spiralPoint(0.01 + (i / N) * 0.95, turns, phase, 0.28));
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, segments, 0.045, 8, false);
}

function makeMaterial(rainbow: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGrow: { value: 0 }, uFade: { value: 1 }, uRainbow: { value: rainbow ? 1 : 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uGrow, uFade, uRainbow;
      varying vec2 vUv;
      vec3 hsv2rgb(vec3 c) {
        vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0);
        return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
      }
      void main() {
        if (vUv.x > uGrow) discard;
        float edge = smoothstep(uGrow, uGrow - 0.03, vUv.x);
        float flow = 0.5 + 0.5 * sin(vUv.x * 120.0 - uTime * 4.0);
        vec3 rainbow = hsv2rgb(vec3(fract(vUv.x * 3.0 - uTime * 0.12), 0.75, 1.0));
        vec3 gold = mix(vec3(1.0, 0.72, 0.25), vec3(1.0, 0.95, 0.75), flow);
        vec3 col = mix(gold, rainbow, uRainbow) * (0.75 + flow * 0.75);
        gl_FragColor = vec4(col, edge * uFade);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Hai dải ruy băng phát sáng (cầu vồng + vàng) quấn quanh cây. */
export function Ribbons({ segments }: { segments: number }) {
  const geoA = useMemo(() => makeRibbon(0, 4.2, segments), [segments]);
  const geoB = useMemo(() => makeRibbon(Math.PI, 4.2, segments), [segments]);
  const matA = useMemo(() => makeMaterial(true), []);
  const matB = useMemo(() => makeMaterial(false), []);
  useEffect(() => () => { geoA.dispose(); geoB.dispose(); }, [geoA, geoB]);
  useEffect(() => () => { matA.dispose(); matB.dispose(); }, [matA, matB]);

  useFrame((state) => {
    const fade = 1 - Math.min(1, motion.scatter * 2.5);
    for (const m of [matA, matB]) {
      m.uniforms.uTime.value = state.clock.elapsedTime;
      m.uniforms.uGrow.value = Math.min(1, motion.grow * 1.02);
      m.uniforms.uFade.value = fade;
    }
  });

  return (
    <group>
      <mesh geometry={geoA} material={matA} frustumCulled={false} />
      <mesh geometry={geoB} material={matB} frustumCulled={false} />
    </group>
  );
}
