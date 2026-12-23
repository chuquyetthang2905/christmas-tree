import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { dayAmount } from '../motion';

// Bảng màu dùng chung cho trời và sương mù (chân trời = màu sương để núi hoà vào trời)
export const SKY = {
  dayTop: new THREE.Color('#4f9be0'),
  dayHorizon: new THREE.Color('#d4e8f7'),
  nightTop: new THREE.Color('#030818'),
  nightHorizon: new THREE.Color('#0d1b3a'),
};
export const SUN_DIR = new THREE.Vector3(-0.55, 0.5, -0.67).normalize();
export const MOON_DIR = new THREE.Vector3(0.5, 0.42, -0.76).normalize();

/** Mái vòm trời: chuyển ngày/đêm, mặt trời, mặt trăng, sao lấp lánh, cực quang. Không bị sương mù. */
export function Sky({ aurora }: { aurora: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uDay: { value: 0 },
          uTime: { value: 0 },
          uAurora: { value: aurora ? 1 : 0 },
          uSunDir: { value: SUN_DIR },
          uMoonDir: { value: MOON_DIR },
          uDayTop: { value: SKY.dayTop },
          uDayHorizon: { value: SKY.dayHorizon },
          uNightTop: { value: SKY.nightTop },
          uNightHorizon: { value: SKY.nightHorizon },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww; // luôn nằm ở mặt phẳng xa nhất
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uDay, uTime, uAurora;
          uniform vec3 uSunDir, uMoonDir, uDayTop, uDayHorizon, uNightTop, uNightHorizon;
          varying vec3 vDir;
          float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
          float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float vnoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash12(i), hash12(i + vec2(1, 0)), u.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), u.x), u.y);
          }
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            float t = pow(clamp(h, 0.0, 1.0), 0.55);
            vec3 col = mix(mix(uNightHorizon, uNightTop, t), mix(uDayHorizon, uDayTop, t), uDay);
            float night = 1.0 - uDay;

            // Mặt trời
            float sd = max(dot(d, uSunDir), 0.0);
            col += uDay * (vec3(1.0, 0.96, 0.85) * smoothstep(0.9993, 0.9997, sd) * 0.8 + vec3(1.0, 0.9, 0.7) * pow(sd, 10.0) * 0.22);

            // Mặt trăng có vết loang
            float md = dot(d, uMoonDir);
            float disk = smoothstep(0.99935, 0.9996, md);
            vec3 mp = d - uMoonDir * md;
            float crater = vnoise(mp.xy * 900.0 + mp.z * 300.0);
            col += night * (vec3(0.82, 0.86, 0.95) * disk * (0.62 + crater * 0.18) + vec3(0.45, 0.55, 0.85) * pow(max(md, 0.0), 80.0) * 0.14);

            // Sao (lấp lánh), mờ dần gần chân trời
            if (night > 0.01) {
              vec3 sp = d * 260.0;
              vec3 cell = floor(sp);
              float r = hash13(cell);
              float star = step(0.986, r) * smoothstep(0.32, 0.0, length(fract(sp) - 0.5));
              float tw = 0.55 + 0.45 * sin(uTime * (0.8 + r * 3.0) + r * 60.0);
              col += night * star * tw * 0.7 * smoothstep(0.02, 0.2, h) * (1.0 - disk);
            }

            // Cực quang nhẹ
            if (uAurora > 0.5 && night > 0.01 && h > 0.04) {
              vec2 q = d.xz / max(h, 0.06);
              float band = sin(q.x * 0.55 + uTime * 0.05 + sin(q.y * 0.35 + uTime * 0.06) * 2.2);
              float n = vnoise(q * 0.9 + vec2(uTime * 0.04, 0.0)) * 0.6 + vnoise(q * 2.3 - vec2(0.0, uTime * 0.05)) * 0.4;
              float a = smoothstep(0.45, 1.0, band * 0.55 + n * 0.7);
              a *= smoothstep(0.06, 0.25, h) * smoothstep(0.75, 0.35, h);
              float curtain = 0.6 + 0.4 * sin(q.x * 6.0 + n * 4.0);
              vec3 ac = mix(vec3(0.12, 0.85, 0.55), vec3(0.45, 0.3, 0.9), smoothstep(0.15, 0.55, h));
              col += night * a * curtain * ac * 0.28;
            }

            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [aurora],
  );
  useEffect(() => () => material.dispose(), [material]);

  useFrame((state) => {
    material.uniforms.uDay.value = dayAmount();
    material.uniforms.uTime.value = state.clock.elapsedTime;
    ref.current?.position.copy(state.camera.position);
  });

  return (
    <mesh ref={ref} material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[400, 32, 16]} />
    </mesh>
  );
}
