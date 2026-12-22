import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { motion } from '../motion';
import { photoUrl, type Photo } from '../api';
import { radiusAt, rng, scatterPoint, staggered, TREE_H, TREE_Y0 } from './treeMath';

const FRAMES = ['#fffaf2', '#fff1f5', '#f2f8ff', '#fffbe6', '#f3fff4'];
const W = 1;
const H = 1.22;

const sharedGeometry = new THREE.PlaneGeometry(W, H);

function makeMaterial(frame: string) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: null as THREE.Texture | null },
      uFrame: { value: new THREE.Color(frame) },
      uAspect: { value: 1 },
      uLoaded: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec3 uFrame;
      uniform float uAspect, uLoaded;
      varying vec2 vUv;
      void main() {
        vec3 col = uFrame * 0.82;
        if (gl_FrontFacing) {
          vec2 w0 = vec2(0.07, 0.24), w1 = vec2(0.93, 0.95);
          vec2 q = (vUv - w0) / (w1 - w0);
          if (q.x >= 0.0 && q.x <= 1.0 && q.y >= 0.0 && q.y <= 1.0) {
            float winAspect = (0.86 * ${W.toFixed(2)}) / (0.71 * ${H.toFixed(2)});
            float r = uAspect / winAspect;
            vec2 uv = q;
            if (r > 1.0) uv.x = (q.x - 0.5) / r + 0.5; else uv.y = (q.y - 0.5) * r + 0.5;
            vec3 photo = texture2D(map, uv).rgb;
            col = mix(vec3(0.15, 0.12, 0.2), photo * 0.9, uLoaded);
          }
        } else {
          col *= 0.75;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.DoubleSide,
  });
}

const loader = new THREE.TextureLoader();

function Polaroid({ photo, index, total, onSelect }: { photo: Photo; index: number; total: number; onSelect: (p: Photo) => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(() => makeMaterial(FRAMES[index % FRAMES.length]), [index]);
  const [hover, setHover] = useState(false);

  const d = useMemo(() => {
    const rand = rng(index * 97 + 13);
    const t = 0.1 + (0.74 * (index + 0.5)) / Math.max(total, 1);
    const th = index * 2.39996 + 0.6;
    const r = radiusAt(t) + 0.55;
    const pos = new THREE.Vector3(Math.cos(th) * r, TREE_Y0 + t * TREE_H, Math.sin(th) * r);
    const look = new THREE.Object3D();
    look.position.copy(pos);
    look.lookAt(pos.x * 2, pos.y + 0.6, pos.z * 2);
    return {
      t,
      pos,
      quat: look.quaternion.clone(),
      scatter: scatterPoint(rand, 11).add(new THREE.Vector3(0, 0.5, 0)),
      scale: 1.0 + 0.6 * (1 - t),
      r: rand(),
    };
  }, [index, total]);

  useEffect(() => {
    let disposed = false;
    let tex: THREE.Texture | null = null;
    loader.load(photoUrl(photo.id, 'thumb'), (t) => {
      if (disposed) return t.dispose();
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      tex = t;
      material.uniforms.map.value = t;
      material.uniforms.uAspect.value = photo.w / photo.h || 1;
      material.uniforms.uLoaded.value = 1;
    });
    return () => {
      disposed = true;
      tex?.dispose();
    };
  }, [photo.id, photo.w, photo.h, material]);
  useEffect(() => () => material.dispose(), [material]);

  const tmp = useMemo(() => ({ q: new THREE.Quaternion(), m: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0) }), []);

  useFrame((state, dt) => {
    const m = ref.current;
    if (!m) return;
    const time = state.clock.elapsedTime;
    const g = THREE.MathUtils.smoothstep(motion.grow, d.t, d.t + 0.12);
    const s = staggered(motion.scatter, d.r);
    m.position.lerpVectors(d.pos, d.scatter, s);
    m.position.y += Math.sin(time * 0.9 + d.r * 10) * 0.04 * (1 + s * 4);
    // ghép: quay ra ngoài; tung: quay về phía camera
    tmp.m.lookAt(state.camera.position, m.position, tmp.up);
    tmp.q.setFromRotationMatrix(tmp.m);
    m.quaternion.copy(d.quat).slerp(tmp.q, s);
    m.rotateZ(Math.sin(time * 1.1 + d.r * 6) * 0.07 * (1 - s));
    const target = d.scale * g * (1 + s * 0.6) * (hover ? 1.12 : 1);
    m.scale.setScalar(THREE.MathUtils.damp(m.scale.x, Math.max(target, 0.0001), 8, dt));
  });

  return (
    <mesh
      ref={ref}
      geometry={sharedGeometry}
      material={material}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 8) return; // đang kéo xoay thì không mở ảnh
        e.stopPropagation();
        onSelect(photo);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = '';
      }}
    />
  );
}

/** Ảnh treo dạng polaroid; bấm để phóng to. */
export function Polaroids({ photos, limit, onSelect }: { photos: Photo[]; limit: number; onSelect: (p: Photo) => void }) {
  const shown = photos.slice(-limit);
  return (
    <group>
      {shown.map((p, i) => (
        <Polaroid key={p.id} photo={p} index={i} total={shown.length} onSelect={onSelect} />
      ))}
    </group>
  );
}
