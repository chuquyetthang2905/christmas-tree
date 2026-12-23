import { useEffect, useMemo } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { gallery, MIXED_STYLE, motion, dayAmount, setPhotoCount } from '../motion';
import { photoUrl, type Photo } from '../api';
import { useGallery } from '../ui/PhotoMenu';
import { frameKits } from './frames';
import { envelope, rng, scatterPoint, staggered, TREE_H, TREE_Y0 } from './treeMath';

const W = 1.1;
const H = 1.35;
const UP = new THREE.Vector3(0, 1, 0);
const unitPlane = new THREE.PlaneGeometry(1, 1);

/**
 * Ảnh đặt trong khung 3D (frames.ts). Shader chỉ lo phần ảnh: lấp đầy ô (cover), cắt theo hình
 * chữ nhật / tròn / bầu dục, bóng đổ nhẹ ở mép trong và giảm sáng ban đêm.
 */
const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  uniform float uAspect, uLoaded, uLight, uHover, uShape, uWinAspect, uBack;
  varying vec2 vUv;
  void main() {
    vec2 q = vUv;
    if (uBack > 0.5) q.x = 1.0 - q.x; // mặt sau: lật để ảnh không bị ngược
    vec2 c = q - 0.5;
    float edge;
    if (uShape > 0.5) {
      float d = length(c) * 2.0; // tròn hoặc bầu dục (ô ảnh đã có đúng tỉ lệ)
      if (d > 1.0) discard;
      edge = smoothstep(1.0, 0.86, d);
    } else {
      vec2 d = min(q, 1.0 - q);
      edge = smoothstep(0.0, 0.05, min(d.x, d.y));
    }
    float r = uAspect / uWinAspect;
    vec2 uv = q;
    if (r > 1.0) uv.x = (q.x - 0.5) / r + 0.5; else uv.y = (q.y - 0.5) * r + 0.5;
    vec3 col = mix(vec3(0.16, 0.13, 0.2), texture2D(map, uv).rgb, uLoaded);
    col *= mix(0.62, 1.0, edge) * uLight * (1.0 + uHover * 0.12);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

function makeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: null as THREE.Texture | null },
      uAspect: { value: 1 },
      uLoaded: { value: 0 },
      uLight: { value: 1 },
      uHover: { value: 0 },
      uShape: { value: 0 },
      uWinAspect: { value: 1 },
      uBack: { value: 0 },
    },
    vertexShader,
    fragmentShader,
  });
}

const loader = new THREE.TextureLoader();

interface Slot {
  mesh: THREE.Group | null;
  mat: THREE.ShaderMaterial;
  backMat: THREE.ShaderMaterial;
  hover: boolean;
  // trạng thái hoạt cảnh
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
  leaf: number; // góc lật album
  // tham số cố định
  treePos: THREE.Vector3;
  treeQuat: THREE.Quaternion;
  treeT: number;
  treeScale: number;
  scatter: THREE.Vector3;
  r: number;
}

function makeSlot(index: number, total: number): Slot {
  const rand = rng(index * 97 + 13);
  const t = 0.12 + (0.7 * (index + 0.5)) / Math.max(total, 1);
  const th = index * 2.39996 + 0.6;
  const y = TREE_Y0 + t * TREE_H;
  const r = envelope(y) + 0.45;
  const treePos = new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r);
  const o = new THREE.Object3D();
  o.position.copy(treePos);
  o.lookAt(treePos.x * 2, treePos.y + 0.5, treePos.z * 2);
  return {
    mesh: null,
    mat: makeMaterial(),
    backMat: (() => {
      const m = makeMaterial();
      m.uniforms.uBack.value = 1;
      return m;
    })(),
    hover: false,
    pos: treePos.clone(),
    quat: o.quaternion.clone(),
    scale: 0.0001,
    leaf: 0,
    treePos,
    treeQuat: o.quaternion.clone(),
    treeT: t,
    treeScale: 0.85 + 0.45 * (1 - t),
    scatter: scatterPoint(rand, 11).add(new THREE.Vector3(0, 0.5, 0)),
    r: rand(),
  };
}

function PhotoMesh({ photo, slot, style, onSelect }: { photo: Photo; slot: Slot; style: number; onSelect: (p: Photo, x: number, y: number) => void }) {
  useEffect(() => {
    let disposed = false;
    let tex: THREE.Texture | null = null;
    loader.load(photoUrl(photo.id, 'thumb'), (t) => {
      if (disposed) return t.dispose();
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      tex = t;
      for (const m of [slot.mat, slot.backMat]) {
        m.uniforms.map.value = t;
        m.uniforms.uAspect.value = photo.w / photo.h || 1;
        m.uniforms.uLoaded.value = 1;
      }
    });
    return () => {
      disposed = true;
      tex?.dispose();
    };
  }, [photo.id, photo.w, photo.h, slot]);

  const kit = frameKits()[style];
  const ph = kit.photo;
  useEffect(() => {
    for (const m of [slot.mat, slot.backMat]) {
      m.uniforms.uShape.value = ph.shape;
      m.uniforms.uWinAspect.value = ph.w / ph.h;
    }
  }, [ph, slot]);

  return (
    <group
      ref={(g) => { slot.mesh = g; }}
      scale={0.0001}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 8) return; // đang kéo xoay thì không mở ảnh
        e.stopPropagation();
        onSelect(photo, e.nativeEvent.clientX, e.nativeEvent.clientY);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        slot.hover = true;
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        slot.hover = false;
        document.body.style.cursor = '';
      }}
    >
      {kit.parts.map((part, k) => (
        <mesh key={`${style}-${k}`} geometry={part.geometry} material={part.material} position={part.position} />
      ))}
      <mesh geometry={unitPlane} material={slot.mat} position={[ph.x, ph.y, ph.zFront]} scale={[ph.w, ph.h, 1]} />
      <mesh geometry={unitPlane} material={slot.backMat} position={[ph.x, ph.y, ph.zBack]} rotation={[0, Math.PI, 0]} scale={[ph.w, ph.h, 1]} />
    </group>
  );
}

/** Ảnh với 6 kiểu khung và 6 kiểu trưng bày; bấm để phóng to. */
export function Photos({ photos, limit, onSelect }: { photos: Photo[]; limit: number; onSelect: (p: Photo, x: number, y: number) => void }) {
  const shown = useMemo(() => photos.slice(-limit), [photos, limit]);
  const slots = useMemo(() => shown.map((_, i) => makeSlot(i, shown.length)), [shown]);
  useEffect(() => () => slots.forEach((s) => { s.mat.dispose(); s.backMat.dispose(); }), [slots]);
  const g = useGallery();
  useEffect(() => setPhotoCount(shown.length), [shown.length]);

  const tmp = useMemo(
    () => ({
      p: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), m: new THREE.Matrix4(),
      v: new THREE.Vector3(), center: new THREE.Vector3(), yaw: 0, cursor: 0, ready: false,
    }),
    [],
  );
  const yawQ = (yaw: number, out: THREE.Quaternion) => out.setFromAxisAngle(UP, yaw);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const time = state.clock.elapsedTime;
    const n = slots.length;
    if (!n) return;
    const cam = state.camera.position;
    const camYaw = Math.atan2(cam.x, cam.z);
    const horiz = Math.hypot(cam.x, cam.z);
    // khoảng cách tới camera cần để một khối rộng 2·hw, cao 2·hh lọt khung hình (kể cả màn hình dọc)
    const pc = state.camera as THREE.PerspectiveCamera;
    const tanV = Math.tan(THREE.MathUtils.degToRad((pc.fov ?? 50) / 2));
    const aspect = state.size.width / Math.max(state.size.height, 1);
    const fit = (hw: number, hh: number) => Math.max(hh / tanV, hw / (tanV * aspect)) * 1.15;
    // làm mượt hướng camera và con trỏ ảnh (quấn vòng theo đường ngắn nhất)
    let dy = camYaw - tmp.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    tmp.yaw += tmp.ready ? dy * (1 - Math.exp(-3 * dt)) : dy;
    let dc = gallery.cursor - tmp.cursor;
    if (gallery.mode !== 'album') dc -= Math.round(dc / n) * n;
    tmp.cursor += dc * (1 - Math.exp(-4 * dt));
    tmp.ready = true;

    const mode = gallery.mode === 'slideshow' ? 'tree' : gallery.mode;
    const k = 1 - Math.exp(-4.5 * dt);
    const light = 0.62 + 0.38 * dayAmount();
    const crowd = Math.min(1.5, (2 * Math.PI * 11) / n / 1.25);

    for (let i = 0; i < n; i++) {
      const s = slots[i];
      const m = s.mesh;
      if (!m) continue;
      let target = 1;
      const rel = i - tmp.cursor;
      if (mode === 'tree') {
        tmp.p.copy(s.treePos);
        tmp.q.copy(s.treeQuat);
        target = s.treeScale * THREE.MathUtils.smoothstep(motion.grow, s.treeT, s.treeT + 0.12);
      } else if (mode === 'carousel') {
        const R = Math.min(13, Math.max(8.5, (n * 1.3) / (2 * Math.PI)));
        const a = tmp.yaw + (2 * Math.PI * rel) / n + Math.sin(time * 0.3) * 0.04;
        tmp.p.set(Math.sin(a) * R, 4.4 + Math.sin(time * 0.9 + i) * 0.25, Math.cos(a) * R);
        yawQ(a, tmp.q);
        target = Math.min(1.7, crowd) * (Math.abs(rel) < 0.5 ? 1.25 : 1);
      } else if (mode === 'spiral') {
        const turns = Math.max(1.6, n / 9);
        const uu = (((rel / n) % 1) + 1) % 1;
        const y = 1.3 + uu * 10.2;
        const R = envelope(y) + 2.3;
        const a = tmp.yaw + uu * turns * Math.PI * 2;
        tmp.p.set(Math.sin(a) * R, y, Math.cos(a) * R);
        yawQ(a, tmp.q);
        target = 1.6 - uu * 0.5;
      } else if (mode === 'album') {
        const dist = THREE.MathUtils.clamp(horiz - fit(W * 2.3 + 0.3, H * 1.15 + 0.3), -4, 14);
        const sc = 2.3;
        tmp.center.set(Math.sin(tmp.yaw) * dist, 5.2, Math.cos(tmp.yaw) * dist);
        const turned = i < gallery.cursor;
        // trang gần trang đang mở nhất nghiêng về phía camera nhiều nhất => nằm trên cùng, không z-fighting
        const depth = turned ? gallery.cursor - 1 - i : i - gallery.cursor;
        const lift = 0.014 * Math.max(0, 8 - depth);
        const goal = turned ? Math.PI - lift : lift;
        s.leaf += (goal - s.leaf) * (1 - Math.exp(-5 * dt));
        yawQ(tmp.yaw - s.leaf, tmp.q);
        // xoay quanh gáy sách: tâm trang = gáy + nửa bề rộng theo hướng trang
        tmp.v.set((W / 2) * sc, 0, 0).applyQuaternion(tmp.q);
        tmp.p.copy(tmp.center).add(tmp.v);
        target = sc;
        // trang đang lật được kéo nhẹ lên cho có cảm giác giấy
        tmp.p.y += Math.sin(s.leaf) * 0.25;
      } else {
        // trái tim dựng đứng trước cây, đập nhẹ
        const dist = THREE.MathUtils.clamp(horiz - fit(5.6, 5.4), -6, 12);
        const tt = (Math.PI * 2 * i) / n;
        const beat = 1 + 0.04 * Math.pow(Math.max(0, Math.sin(time * 2.6)), 6);
        const hx = 16 * Math.pow(Math.sin(tt), 3) * 0.3 * beat;
        const hy = (13 * Math.cos(tt) - 5 * Math.cos(2 * tt) - 2 * Math.cos(3 * tt) - Math.cos(4 * tt)) * 0.3 * beat;
        yawQ(tmp.yaw, tmp.q);
        tmp.v.set(hx, hy, 0).applyQuaternion(tmp.q);
        tmp.p.set(Math.sin(tmp.yaw) * dist, 6.6, Math.cos(tmp.yaw) * dist).add(tmp.v);
        target = Math.min(1.25, 24 / n / 1.15);
      }
      if (mode !== 'album') s.leaf += (0 - s.leaf) * k;

      // tung: bay ra và quay về phía camera
      const sc = staggered(motion.scatter, s.r);
      if (sc > 0) {
        tmp.p.lerp(s.scatter, sc);
        tmp.m.lookAt(cam, tmp.p, UP);
        tmp.q2.setFromRotationMatrix(tmp.m);
        tmp.q.slerp(tmp.q2, sc);
        target *= 1 + sc * 0.5;
      }

      s.pos.lerp(tmp.p, k);
      s.quat.slerp(tmp.q, k);
      m.position.copy(s.pos);
      m.position.y += Math.sin(time * 0.9 + s.r * 10) * 0.035;
      m.quaternion.copy(s.quat);
      if (mode === 'tree') m.rotateZ(Math.sin(time * 1.1 + s.r * 6) * 0.07 * (1 - sc));
      s.scale = THREE.MathUtils.damp(s.scale, Math.max(target * (s.hover ? 1.1 : 1), 0.0001), 7, dt);
      m.scale.setScalar(s.scale);

      for (const mat of [s.mat, s.backMat]) {
        mat.uniforms.uLight.value = light;
        mat.uniforms.uHover.value = s.hover ? 1 : 0;
      }
    }
  });

  return (
    <group>
      {shown.map((p, i) => slots[i] && <PhotoMesh key={p.id} photo={p} slot={slots[i]} style={g.frameStyle === MIXED_STYLE ? i % MIXED_STYLE : g.frameStyle} onSelect={onSelect} />)}
    </group>
  );
}
