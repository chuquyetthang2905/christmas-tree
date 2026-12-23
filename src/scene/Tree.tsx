import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { dayAmount, motion, nightAmount } from '../motion';
import { GeoBuilder, PRIM } from './geom';
import { areaT, conePoint, envelope, rng, scatterPoint, smooth01, staggered, TREE_H, TREE_R, TREE_TOP, TREE_Y0 } from './treeMath';

/**
 * Cây thông hạt kiểu "tung ra khối cầu ⇄ ghép thành cây":
 * tán lá hàng chục nghìn hạt xanh ngọc lục bảo, đèn màu nhấp nháy, hộp quà / quả châu / kẹo gậy xoay chậm,
 * hạt lấp lánh bạc bao quanh.
 *
 * Cân bằng độ sáng (khác cách cộng sáng thường thấy):
 *  - hạt rải đều theo DIỆN TÍCH mặt nón và dồn ra lớp ngoài => ngọn và lõi không đặc/chói hơn phần còn lại;
 *  - hạt lá vẽ đục, có kiểm tra độ sâu (không cộng sáng chồng chất) => màu đều, chỉ đèn và sao mới phát quang;
 *  - đèn nhấp nháy trong biên độ hẹp, chỉ vài phần trăm hạt lấp lánh.
 */

/** Vị trí làn sóng sáng (0 = gốc, 1 = ngọn): cứ 7 giây quét một lần, mất 2,2 giây. */
const waveAt = (t: number) => {
  const k = (t % 7) / 2.2;
  return k <= 1 ? -0.1 + k * 1.2 : -1;
};

/** Mức "đã mọc" của một phần tử ở độ cao tương đối f (0 = gốc, 1 = ngọn). */
const growAt = (f: number) => smooth01((motion.grow - f * 0.85) / 0.15);

function useDirty() {
  const last = useRef({ g: -1, s: -1 });
  return () => {
    const l = last.current;
    if (Math.abs(l.g - motion.grow) < 1e-4 && Math.abs(l.s - motion.scatter) < 1e-4) return false;
    l.g = motion.grow;
    l.s = motion.scatter;
    return true;
  };
}

/** Hệ số đổi từ kích thước thế giới sang pixel cho gl_PointSize. */
function useProjScale() {
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  return (size.height * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 50) / 2)));
}

// ---------- Tán lá: hạt xanh ngọc lục bảo ----------
function Foliage({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const rand = rng(1225);
    const pos = new Float32Array(count * 3);
    const sc = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    const tt = new Float32Array(count);
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const t = areaT(rand()) * 0.985;
      const y = TREE_Y0 + t * TREE_H;
      const R = envelope(y);
      // phần lớn hạt nằm ở lớp vỏ ngoài (phần nhìn thấy), lõi thưa
      const r = R * (0.6 + 0.4 * Math.sqrt(rand())) + 0.06;
      const th = rand() * Math.PI * 2;
      pos.set([Math.cos(th) * r, y, Math.sin(th) * r], i * 3);
      scatterPoint(rand, 13, v);
      sc.set([v.x, v.y, v.z], i * 3);
      rnd[i] = rand();
      tt[i] = t;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aScatter', new THREE.BufferAttribute(sc, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    g.setAttribute('aT', new THREE.BufferAttribute(tt, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 22);
    return g;
  }, [count]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uGrow: { value: 0 },
          uScatter: { value: 0 },
          uSize: { value: 0.17 },
          uProj: { value: 800 },
          uMaxPx: { value: 12 },
          uNight: { value: 1 },
          uLight: { value: 1 },
          uWave: { value: -1 },
        },
        vertexShader: /* glsl */ `
          uniform float uTime, uGrow, uScatter, uSize, uProj, uMaxPx;
          attribute vec3 aScatter;
          attribute float aRand;
          attribute float aT;
          varying float vRand;
          varying float vT;
          varying float vGlint;
          float cubicInOut(float t) { return t < 0.5 ? 4.0 * t * t * t : 0.5 * pow(2.0 * t - 2.0, 3.0) + 1.0; }
          void main() {
            // mỗi hạt tung/ghép lệch nhịp một chút
            float s = cubicInOut(clamp(uScatter * 1.35 - aRand * 0.35, 0.0, 1.0));
            vec3 drift = vec3(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 25.0), sin(uTime * 1.5 + aRand * 31.0));
            vec3 p = mix(position + drift * 0.015, aScatter + drift * 0.35, s);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float grow = smoothstep(aT * 0.85, aT * 0.85 + 0.15, uGrow);
            // khi tung: hạt nhỏ lại (như bụi lấp lánh), có trần kích thước để hạt bay sát camera không che màn hình
            float size = uSize * (0.75 + aRand * 0.6) * mix(1.0, 0.45, s);
            gl_PointSize = min(size * uProj * grow / max(-mv.z, 0.5), uMaxPx);
            gl_Position = projectionMatrix * mv;
            vRand = aRand;
            vT = aT;
            vGlint = step(0.965, fract(aRand * 91.7)); // ~3.5% hạt là ánh kim tuyến
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uNight, uLight, uWave;
          varying float vRand;
          varying float vT;
          varying float vGlint;
          void main() {
            vec2 c = gl_PointCoord - 0.5;
            float d2 = dot(c, c);
            if (d2 > 0.25) discard;
            // bóng tròn nhẹ: giữa sáng hơn mép một chút (giống hạt cườm), không cộng sáng
            float shade = 0.72 + 0.28 * sqrt(1.0 - 4.0 * d2);
            // màu ở không gian tuyến tính (colorspace_fragment sẽ đổi sang sRGB)
            vec3 deep = vec3(0.0003, 0.040, 0.014);   // #013a1f
            vec3 emerald = vec3(0.002, 0.105, 0.036); // #075a35 (ngọc lục bảo)
            vec3 bright = vec3(0.012, 0.215, 0.066);  // #1c8048
            vec3 col = mix(deep, emerald, smoothstep(0.0, 0.6, vRand));
            col = mix(col, bright, smoothstep(0.75, 1.0, vRand));
            col *= 0.95 + 0.12 * vT; // ngọn sáng hơn gốc rất ít
            col *= shade * uLight;
            // làn sóng sáng quét từ gốc lên ngọn (cả ngày lẫn đêm)
            float wave = exp(-pow((vT - uWave) / 0.045, 2.0));
            col += vec3(0.55, 0.75, 0.35) * wave * (0.35 + 0.5 * uNight) * (0.6 + 0.8 * vRand);
            // lấp lánh ánh sáng trên hạt lá xanh: ~22% hạt chớp sáng từng nhịp (xung nhọn), có điểm sáng trắng ở tâm hạt
            float sp = step(0.78, fract(vRand * 53.17 + 0.31));
            float ph = uTime * (0.8 + fract(vRand * 29.3) * 1.6) + vRand * 100.0;
            float pulse = pow(max(0.0, sin(ph)), 12.0);
            float core = smoothstep(0.22, 0.0, length(c));
            vec3 sparkCol = mix(vec3(0.55, 1.0, 0.65), vec3(1.0, 0.98, 0.85), core);
            col += sparkCol * sp * pulse * (0.9 + 1.6 * uNight) * (0.5 + 0.8 * core);
            col += vec3(0.25, 0.7, 0.4) * sp * 0.05 * uNight; // quầng xanh nền cho hạt lấp lánh
            if (vGlint > 0.5) {
              float tw = 0.5 + 0.5 * sin(uTime * (1.5 + vRand * 2.5) + vRand * 60.0);
              vec3 gold = mix(vec3(1.0, 0.64, 0.18), vec3(0.88, 0.92, 1.0), step(0.5, fract(vRand * 13.0)));
              col = gold * (mix(0.5, 0.6 + 0.9 * tw, uNight) + wave * 2.0) * shade;
            }
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  const proj = useProjScale();
  const dpr = useThree((s) => s.viewport.dpr);
  useFrame((state) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uGrow.value = motion.grow;
    u.uScatter.value = motion.scatter;
    u.uProj.value = proj;
    u.uMaxPx.value = 12 * dpr;
    // ít hạt hơn (máy yếu) thì hạt to hơn để tán vẫn kín
    u.uSize.value = 0.17 * Math.sqrt(16000 / count);
    u.uNight.value = nightAmount();
    u.uLight.value = 1.0 + 0.45 * dayAmount();
    u.uWave.value = waveAt(state.clock.elapsedTime);
  });

  return <points geometry={geometry} material={material} />;
}

/** Hình nón vô hình chỉ để đổ bóng tán cây xuống tuyết. */
function ShadowCone() {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(TREE_R, TREE_H, 24, 1, true);
    g.translate(0, TREE_Y0 + TREE_H / 2, 0);
    return g;
  }, []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const k = (1 - motion.scatter) * smooth01(motion.grow);
    m.visible = k > 0.02;
    m.scale.set(k, Math.max(k, 0.0001), k);
  });
  return <mesh ref={ref} geometry={geo} material={mat} castShadow />;
}

// ---------- Đèn màu: rải đều theo xoắn Fibonacci, nhấp nháy dịu ----------
const LIGHT_COLORS = ['#ff4a4a', '#4dff7a', '#4d8bff', '#ffd54a'];

function TreeLights({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(() => {
    const rand = rng(7);
    return Array.from({ length: count }, (_, i) => {
      const p = conePoint(i, count, 0.12, 0.7);
      return { p, sc: scatterPoint(rand, 14), f: (p.y - TREE_Y0) / TREE_H, r: rand() };
    });
  }, [count]);

  const geometry = useMemo(() => {
    const g = new THREE.SphereGeometry(0.075, 8, 6);
    const rand = rng(99);
    const col = new Float32Array(data.length * 3);
    const phase = new Float32Array(data.length);
    const c = new THREE.Color();
    data.forEach((_, i) => {
      // xen kẽ 4 màu theo thứ tự xoắn => hai bóng cạnh nhau không trùng màu
      c.set(LIGHT_COLORS[i % LIGHT_COLORS.length]);
      col.set([c.r, c.g, c.b], i * 3);
      phase[i] = rand();
    });
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(col, 3));
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    return g;
  }, [data]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uNight: { value: 1 } },
        vertexShader: /* glsl */ `
          uniform float uTime;
          attribute vec3 aColor;
          attribute float aPhase;
          varying vec3 vColor;
          varying float vBlink;
          void main() {
            vColor = aColor;
            float speed = 1.2 + fract(aPhase * 7.31) * 1.6;
            vBlink = 0.5 + 0.5 * sin(uTime * speed + aPhase * 6.2831);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uNight;
          varying vec3 vColor;
          varying float vBlink;
          void main() {
            // biên độ hẹp (0.6–1.0) để cây không chớp loá
            float on = uNight * (0.6 + 0.4 * vBlink);
            vec3 offCol = vColor * 0.35 + 0.05;
            gl_FragColor = vec4(mix(offCol, vColor * 2.1, on), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  const tmp = useMemo(() => new THREE.Object3D(), []);
  const dirty = useDirty();
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uNight.value = nightAmount();
    const m = ref.current;
    if (!m || !dirty()) return;
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      tmp.position.lerpVectors(d.p, d.sc, staggered(motion.scatter, d.r));
      tmp.scale.setScalar(Math.max(growAt(d.f), 0.0001));
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geometry, material, data.length]} frustumCulled={false} />;
}

// ---------- Hộp quà, quả châu, kẹo gậy: xoay chậm, rải đều ----------
const GIFT_COLORS = ['#c62828', '#e0b021', '#1e63b8', '#2e7d32'];

function candyCaneGeometry() {
  // thân + móc cong, sọc đỏ trắng bằng màu đỉnh
  const b = new GeoBuilder();
  for (let i = 0; i < 6; i++) b.add(PRIM.cyl6, i % 2 ? '#ffffff' : '#d32f2f', [0, -0.45 + i * 0.15, 0], [0, 0, 0], [0.13, 0.15, 0.13]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 5) * Math.PI;
    b.add(PRIM.sphere, i % 2 ? '#ffffff' : '#d32f2f', [0.16 - Math.cos(a) * 0.16, 0.45 + Math.sin(a) * 0.16, 0], [0, 0, 0], 0.13);
  }
  return b.build();
}

function giftGeometry() {
  const b = new GeoBuilder();
  b.add(PRIM.box, '#ffffff', [0, 0, 0], [0, 0, 0], 0.5);
  b.add(PRIM.box, '#f3d27a', [0, 0, 0], [0, 0, 0], [0.09, 0.51, 0.51]);
  b.add(PRIM.box, '#f3d27a', [0, 0, 0], [0, 0, 0], [0.51, 0.51, 0.09]);
  b.add(PRIM.torus, '#f3d27a', [-0.06, 0.3, 0], [0, 0, 0.6], 0.14);
  b.add(PRIM.torus, '#f3d27a', [0.06, 0.3, 0], [0, 0, -0.6], 0.14);
  return b.build();
}

interface OrnData {
  p: THREE.Vector3;
  sc: THREE.Vector3;
  f: number;
  r: number;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  scale: number;
}

function OrnamentSet({ items, geometry, material, colors }: {
  items: OrnData[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  colors: string[];
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new THREE.Color();
    items.forEach((_, i) => m.setColorAt(i, c.set(colors[i % colors.length])));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items, colors]);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  useFrame((_, rawDt) => {
    const m = ref.current;
    if (!m) return;
    const dt = Math.min(rawDt, 0.1);
    for (let i = 0; i < items.length; i++) {
      const d = items[i];
      d.rot.x += d.spin.x * dt;
      d.rot.y += d.spin.y * dt;
      d.rot.z += d.spin.z * dt;
      tmp.position.lerpVectors(d.p, d.sc, staggered(motion.scatter, d.r));
      tmp.rotation.copy(d.rot);
      tmp.scale.setScalar(Math.max(d.scale * growAt(d.f), 0.0001));
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow frustumCulled={false} />;
}

function Ornaments({ count }: { count: number }) {
  const sets = useMemo(() => {
    const rand = rng(31);
    const out: OrnData[][] = [[], [], []];
    for (let i = 0; i < count; i++) {
      const type = i % 3; // 0 hộp quà, 1 quả châu, 2 kẹo gậy
      const p = conePoint(i, count, 0.1, 2.1);
      out[type].push({
        p,
        sc: scatterPoint(rand, 13),
        f: (p.y - TREE_Y0) / TREE_H,
        r: rand(),
        rot: new THREE.Euler(rand() * 6, rand() * 6, rand() * 6),
        // xoay chậm, mỗi món một kiểu
        spin: new THREE.Vector3((rand() - 0.5) * 0.8, (rand() - 0.5) * 1.2, (rand() - 0.5) * 0.8),
        scale: (type === 2 ? 0.75 : 0.62) + rand() * 0.3,
      });
    }
    return out;
  }, [count]);

  const geos = useMemo(() => ({ gift: giftGeometry(), ball: new THREE.SphereGeometry(0.26, 18, 12), cane: candyCaneGeometry() }), []);
  const mats = useMemo(
    () => ({
      // màu hộp quà lấy từ instanceColor nhân với màu đỉnh (thân trắng, ruy băng vàng)
      gift: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 }),
      ball: new THREE.MeshStandardMaterial({ roughness: 0.18, metalness: 0.75, envMapIntensity: 1.2 }),
      cane: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 }),
    }),
    [],
  );
  // tự phát sáng nhẹ theo chính màu của món đồ, để ban đêm không bị đen
  const glow = useMemo(() => ({ value: 0.2 }), []);
  useMemo(() => {
    Object.values(mats).forEach((m) => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uGlow = glow;
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uGlow;')
          .replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\n#if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )\n totalEmissiveRadiance += diffuseColor.rgb * uGlow;\n#endif',
          );
      };
    });
  }, [mats, glow]);
  useFrame(() => {
    glow.value = 0.08 + 0.3 * nightAmount();
  });
  useEffect(
    () => () => {
      Object.values(geos).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geos, mats],
  );

  return (
    <group>
      <OrnamentSet items={sets[0]} geometry={geos.gift} material={mats.gift} colors={GIFT_COLORS} />
      <OrnamentSet items={sets[1]} geometry={geos.ball} material={mats.ball} colors={GIFT_COLORS} />
      <OrnamentSet items={sets[2]} geometry={geos.cane} material={mats.cane} colors={['#ffffff']} />
    </group>
  );
}

// ---------- Hạt lấp lánh bạc bao quanh cây ----------
function Sparkles({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const rand = rng(404);
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const th = rand() * Math.PI * 2;
      const y = rand() * (TREE_TOP + 2);
      const r = envelope(Math.max(y, TREE_Y0)) + 0.6 + rand() * 3.2;
      pos.set([Math.cos(th) * r, y, Math.sin(th) * r], i * 3);
      rnd[i] = rand();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 14);
    return g;
  }, [count]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uProj: { value: 800 }, uI: { value: 1 } },
        vertexShader: /* glsl */ `
          uniform float uTime, uProj;
          attribute float aRand;
          varying float vA;
          void main() {
            vec3 p = position;
            float h = ${(TREE_TOP + 2).toFixed(2)};
            p.y = mod(p.y + uTime * (0.15 + aRand * 0.25), h); // trôi chậm lên trên
            p.x += sin(uTime * 0.6 + aRand * 30.0) * 0.25;
            p.z += cos(uTime * 0.5 + aRand * 20.0) * 0.25;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float tw = 0.5 + 0.5 * sin(uTime * (2.0 + aRand * 3.0) + aRand * 50.0);
            vA = tw * smoothstep(0.0, 0.8, p.y) * smoothstep(h, h - 1.5, p.y);
            gl_PointSize = (0.06 + 0.08 * aRand) * uProj / max(-mv.z, 0.5);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uI;
          varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float a = smoothstep(0.5, 0.0, d) * vA * uI;
            gl_FragColor = vec4(vec3(0.92, 0.95, 1.0) * a * 1.4, a);
            #include <colorspace_fragment>
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const proj = useProjScale();
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uProj.value = proj;
    material.uniforms.uI.value = (0.25 + 0.75 * nightAmount()) * smooth01(motion.grow);
  });
  return <points geometry={geometry} material={material} />;
}

// ---------- Dải sáng lung linh: ruy băng quấn xoắn, đốm sáng chạy dọc dải ----------
function ribbonGeometry(strands: number, segs: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const turns = 3.2;
  const width = 0.12;
  let base = 0;
  for (let s = 0; s < strands; s++) {
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const t = 0.03 + u * 0.9;
      const y = TREE_Y0 + t * TREE_H;
      const th = u * turns * Math.PI * 2 + (s / strands) * Math.PI * 2;
      const r = envelope(y) + 0.22;
      // dải nghiêng theo sườn nón: hai mép cách nhau theo phương thẳng đứng
      for (const e of [-1, 1]) {
        pos.push(Math.cos(th) * (r + e * width * 0.42), y + e * width * 0.9, Math.sin(th) * (r + e * width * 0.42));
        uv.push(u, e < 0 ? 0 : 1);
      }
      if (i < segs) {
        const a = base + i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    base += (segs + 1) * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function LightRibbons({ segments }: { segments: number }) {
  const geometry = useMemo(() => ribbonGeometry(3, segments), [segments]);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uGrow: { value: 0 }, uScatter: { value: 0 }, uNight: { value: 1 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying float vY;
          void main() {
            vUv = uv;
            vY = position.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uGrow, uScatter, uNight;
          varying vec2 vUv;
          varying float vY;
          float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main() {
            float t = (vY - ${TREE_Y0.toFixed(2)}) / ${TREE_H.toFixed(2)};
            if (t > uGrow * 1.05 - 0.05) discard;                         // mọc theo cây
            if (hash(floor(vUv * vec2(400.0, 3.0))) < uScatter * 1.2) discard; // tan ra khi tung
            float across = abs(vUv.y - 0.5) * 2.0;
            float edge = smoothstep(1.0, 0.55, across);
            // đốm sáng chạy dọc dải (lên trên) + kim tuyến nhấp nháy
            float run = pow(0.5 + 0.5 * sin((vUv.x * 46.0 - uTime * 2.2)), 10.0);
            float run2 = pow(0.5 + 0.5 * sin((vUv.x * 13.0 + uTime * 0.9)), 6.0);
            vec2 cell = floor(vec2(vUv.x * 900.0, vUv.y * 4.0));
            float glit = step(0.86, hash(cell)) * (0.5 + 0.5 * sin(uTime * 9.0 + hash(cell + 7.0) * 40.0));
            vec3 satin = mix(vec3(0.85, 0.5, 0.12), vec3(1.0, 0.82, 0.45), 0.4 + 0.6 * (1.0 - across));
            // nền dịu, chỉ các đốm sáng chạy và kim tuyến mới rực lên (vượt ngưỡng bloom cả ngày lẫn đêm)
            float lum = mix(0.55, 0.32, uNight) + 2.6 * run + 0.35 * run2 + 2.4 * glit;
            vec3 col = satin * lum * edge;
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
        side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame((state) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uGrow.value = motion.grow;
    u.uScatter.value = motion.scatter;
    u.uNight.value = nightAmount();
  });
  return <mesh geometry={geometry} material={material} />;
}

/** Quầng sáng ấm phía sau cây (ban đêm), luôn quay về camera. */
function TreeHalo() {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uI: { value: 0 }, uTime: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uI, uTime;
          varying vec2 vUv;
          void main() {
            vec2 c = (vUv - vec2(0.5, 0.42)) * vec2(1.6, 1.0);
            float d = length(c);
            float a = pow(max(0.0, 1.0 - d * 2.0), 2.4) * uI * (0.9 + 0.1 * sin(uTime * 1.3));
            gl_FragColor = vec4(vec3(1.0, 0.78, 0.45) * a, a);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    // quay về camera theo phương ngang, lùi ra sau cây một chút
    const cam = state.camera.position;
    const a = Math.atan2(cam.x, cam.z);
    m.rotation.y = a;
    m.position.set(-Math.sin(a) * 1.5, TREE_Y0 + TREE_H * 0.45, -Math.cos(a) * 1.5);
    material.uniforms.uI.value = 0.32 * nightAmount() * (1 - motion.scatter) * smooth01(motion.grow);
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh ref={ref} material={material} renderOrder={-1}>
      <planeGeometry args={[TREE_R * 3.4, TREE_H * 1.6]} />
    </mesh>
  );
}

function TrunkAndPresents({ shadows }: { shadows: boolean }) {
  const geometry = useMemo(() => {
    const b = new GeoBuilder();
    b.add(PRIM.cyl, '#4a2e1c', [0, 0.8, 0], [0, 0, 0], [0.6, 1.7, 0.6]);
    b.add(PRIM.cyl, '#3b2416', [0, 0.12, 0], [0, 0, 0], [0.95, 0.25, 0.95]);
    const rand = rng(1224);
    const colors = ['#9e1b32', '#1f5f8b', '#d9a521', '#2e6b3c', '#7a2b8f', '#e7e2d6'];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rand() * 0.4;
      const r = 2.4 + rand() * 2.2;
      const s = 0.45 + rand() * 0.5;
      const h = s * (0.7 + rand() * 0.6);
      const rot = rand() * Math.PI;
      const ribbon = i % 3 === 0 ? '#f2efe6' : '#d6b04c';
      const save = b.base.clone();
      b.base.makeRotationY(rot).setPosition(Math.cos(a) * r, 0, Math.sin(a) * r);
      b.add(PRIM.box, colors[i % colors.length], [0, h / 2, 0], [0, 0, 0], [s, h, s * 0.9]);
      b.add(PRIM.box, ribbon, [0, h / 2, 0], [0, 0, 0], [s * 0.16, h + 0.01, s * 0.9 + 0.01]);
      b.add(PRIM.box, ribbon, [0, h / 2, 0], [0, 0, 0], [s + 0.01, h + 0.01, s * 0.16]);
      b.add(PRIM.torus, ribbon, [-s * 0.1, h + s * 0.07, 0], [0, 0, 0.6], s * 0.22);
      b.add(PRIM.torus, ribbon, [s * 0.1, h + s * 0.07, 0], [0, 0, -0.6], s * 0.22);
      b.base.copy(save);
    }
    return b.build();
  }, []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <mesh geometry={geometry} material={material} castShadow={shadows} receiveShadow={shadows} />;
}

export function Tree({ foliage, lights, ornaments, sparkles, shadows }: {
  foliage: number; lights: number; ornaments: number; sparkles: number; shadows: boolean;
}) {
  return (
    <group>
      <TreeHalo />
      <TrunkAndPresents shadows={shadows} />
      <LightRibbons segments={Math.round(foliage / 40)} />
      {shadows && <ShadowCone />}
      <Foliage count={foliage} />
      <Ornaments count={ornaments} />
      <TreeLights count={lights} />
      <Sparkles count={sparkles} />
    </group>
  );
}

export { TREE_TOP };
