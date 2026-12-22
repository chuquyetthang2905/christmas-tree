import * as THREE from 'three';

/**
 * Vật liệu hạt phát sáng dùng chung cho tán lá và dây đèn.
 * Mọi chuyển động (mọc, tung/ghép, nhấp nháy) đều tính trên GPU.
 */
export function makeGlowMaterial({ size, twinkle, brightness }: { size: number; twinkle: number; brightness: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGrow: { value: 0 },
      uScatter: { value: 0 },
      uSize: { value: size },
      uPixelRatio: { value: 1 },
      uTwinkle: { value: twinkle },
      uBright: { value: brightness },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uGrow, uScatter, uSize, uPixelRatio, uTwinkle;
      attribute vec3 aScatter;
      attribute vec3 aColor;
      attribute float aRand;
      attribute float aT;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        // Mọc từ gốc lên ngọn: hạt xuất hiện khi "mặt mọc" đi qua độ cao của nó
        float g = smoothstep(aT * 0.92, aT * 0.92 + 0.08, uGrow);
        vec3 p = mix(vec3(0.0, position.y * 0.6, 0.0), position, g);
        float ang = (1.0 - g) * 4.0;
        float c = cos(ang), s = sin(ang);
        p.xz = mat2(c, -s, s, c) * p.xz;
        p += 0.035 * vec3(sin(uTime * 1.3 + aRand * 40.0), sin(uTime * 1.7 + aRand * 23.0), cos(uTime * 1.1 + aRand * 31.0));

        float sc = clamp(uScatter * 1.35 - aRand * 0.35, 0.0, 1.0);
        sc = sc * sc * (3.0 - 2.0 * sc);
        vec3 drift = vec3(sin(uTime * 0.4 + aRand * 10.0), cos(uTime * 0.3 + aRand * 7.0), sin(uTime * 0.35 + aRand * 5.0)) * 0.6;
        p = mix(p, aScatter + drift, sc);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float tw = 0.5 + 0.5 * sin(uTime * (1.5 + aRand * 3.5) + aRand * 60.0);
        float tws = mix(1.0, 0.45 + 0.9 * tw, uTwinkle);
        gl_PointSize = uSize * (0.55 + aRand * 0.9) * tws * uPixelRatio * g / max(-mv.z, 0.5);
        gl_Position = projectionMatrix * mv;
        vColor = aColor * tws;
        vAlpha = g;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uBright;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.05, d);
        float core = smoothstep(0.2, 0.0, d);
        gl_FragColor = vec4(vColor * uBright * (a * 0.55 + core * 1.1), a * vAlpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
