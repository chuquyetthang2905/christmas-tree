import { Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import { Clone, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { ModelManifest } from '../assets';
import { motion } from '../motion';
import { rng } from './treeMath';

const TRACK_R = 5.6;
const ROOF_ROT = new THREE.Euler(0, Math.PI / 2, Math.PI / 2, 'ZYX');

/** Model GLB tự host (Kenney Holiday Kit, CC0). Tắt Draco/Meshopt để không tải decoder từ CDN. */
function Glb({ url, scale = 1 }: { url: string; scale?: number }) {
  const { scene } = useGLTF(url, false, false);
  return <Clone object={scene} scale={scale} />;
}

function WithModel({ url, scale, children }: { url?: string; scale?: number; children: ReactNode }) {
  if (!url) return <>{children}</>;
  return (
    <Suspense fallback={children}>
      <Glb url={url} scale={scale} />
    </Suspense>
  );
}

// ---------- Hộp quà ----------
const GIFT_COLORS = ['#e0115f', '#1e90ff', '#ffcc00', '#7b2ff7', '#00c27a', '#ff6a00', '#ff4fa3'];

function GiftBox({ size, color, ribbon }: { size: [number, number, number]; color: string; ribbon: string }) {
  const [w, h, d] = size;
  return (
    <group>
      <mesh position-y={h / 2}>
        <boxGeometry args={size} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.25} />
      </mesh>
      <mesh position-y={h / 2}>
        <boxGeometry args={[w * 0.16, h + 0.01, d + 0.01]} />
        <meshStandardMaterial color={ribbon} metalness={0.9} roughness={0.25} emissive={ribbon} emissiveIntensity={0.25} />
      </mesh>
      <mesh position-y={h / 2}>
        <boxGeometry args={[w + 0.01, h + 0.01, d * 0.16]} />
        <meshStandardMaterial color={ribbon} metalness={0.9} roughness={0.25} emissive={ribbon} emissiveIntensity={0.25} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * w * 0.12, h + w * 0.08, 0]} rotation={[0, 0, s * 0.6]}>
          <torusGeometry args={[w * 0.12, w * 0.035, 8, 20]} />
          <meshStandardMaterial color={ribbon} metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

function Gifts({ models }: { models: string[] }) {
  const gifts = useMemo(() => {
    const rand = rng(1224);
    return Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 + rand() * 0.4;
      const r = 2.4 + rand() * 1.8;
      const s = 0.45 + rand() * 0.55;
      return {
        pos: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number],
        rot: rand() * Math.PI,
        size: [s, s * (0.7 + rand() * 0.6), s * (0.8 + rand() * 0.4)] as [number, number, number],
        color: GIFT_COLORS[i % GIFT_COLORS.length],
        ribbon: i % 3 === 0 ? '#f5f5f5' : '#ffd24a',
        model: models.length ? models[i % models.length] : undefined,
      };
    });
  }, [models]);
  return (
    <group>
      {gifts.map((g, i) => (
        <group key={i} position={g.pos} rotation-y={g.rot}>
          <WithModel url={g.model} scale={1.6}>
            <GiftBox size={g.size} color={g.color} ribbon={g.ribbon} />
          </WithModel>
        </group>
      ))}
    </group>
  );
}

// ---------- Nhà gỗ ----------
function CabinGeo() {
  return (
    <group>
      <mesh position-y={1}>
        <boxGeometry args={[3.2, 2, 2.6]} />
        <meshStandardMaterial color="#6b3b22" roughness={0.9} />
      </mesh>
      {/* mái lăng trụ tam giác phủ tuyết */}
      <mesh position-y={2.75} rotation={ROOF_ROT}>
        <cylinderGeometry args={[1.5, 1.5, 3.6, 3]} />
        <meshStandardMaterial color="#3a1f14" roughness={0.8} flatShading />
      </mesh>
      <mesh position-y={2.8} rotation={ROOF_ROT}>
        <cylinderGeometry args={[1.48, 1.48, 3.7, 3]} />
        <meshStandardMaterial color="#f2f6ff" roughness={0.95} flatShading />
      </mesh>
      <mesh position={[0.9, 3.4, -0.4]}>
        <boxGeometry args={[0.4, 1, 0.4]} />
        <meshStandardMaterial color="#7a4a3a" roughness={0.9} />
      </mesh>
      {/* cửa và cửa sổ sáng ấm */}
      <mesh position={[0, 0.65, 1.31]}>
        <planeGeometry args={[0.7, 1.3]} />
        <meshStandardMaterial color="#2b170e" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.0, 1.2, 1.31]}>
          <planeGeometry args={[0.6, 0.55]} />
          <meshStandardMaterial color="#ffb347" emissive="#ffa630" emissiveIntensity={3} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Cabin({ url }: { url?: string }) {
  return (
    <group position={[-9.5, 0, -7]} rotation-y={0.75}>
      <WithModel url={url} scale={2.2}>
        <CabinGeo />
      </WithModel>
    </group>
  );
}

// ---------- Tàu hoả ----------
function Locomotive() {
  return (
    <group>
      <mesh position-y={0.22}>
        <boxGeometry args={[1.25, 0.18, 0.55]} />
        <meshStandardMaterial color="#1b1b24" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0.18, 0.5, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.24, 0.24, 0.85, 20]} />
        <meshStandardMaterial color="#c8102e" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[-0.42, 0.62, 0]}>
        <boxGeometry args={[0.42, 0.62, 0.56]} />
        <meshStandardMaterial color="#c8102e" metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh position={[-0.42, 0.97, 0]}>
        <boxGeometry args={[0.52, 0.06, 0.64]} />
        <meshStandardMaterial color="#ffd24a" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0.42, 0.85, 0]}>
        <cylinderGeometry args={[0.09, 0.06, 0.32, 12]} />
        <meshStandardMaterial color="#222" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0.63, 0.5, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.08, 0.08, 0.05, 16]} />
        <meshStandardMaterial color="#fff6c0" emissive="#ffe680" emissiveIntensity={4} toneMapped={false} />
      </mesh>
      <Wheels />
    </group>
  );
}

function Wheels() {
  return (
    <>
      {[-0.4, 0, 0.4].flatMap((x) =>
        [-0.28, 0.28].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.13, z]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.13, 0.13, 0.06, 16]} />
            <meshStandardMaterial color="#d4af37" metalness={0.9} roughness={0.25} />
          </mesh>
        )),
      )}
    </>
  );
}

function Wagon({ color }: { color: string }) {
  return (
    <group>
      <mesh position-y={0.4}>
        <boxGeometry args={[0.95, 0.4, 0.55]} />
        <meshStandardMaterial color={color} metalness={0.4} roughness={0.35} />
      </mesh>
      <group position={[-0.15, 0.6, 0]} scale={0.6}>
        <GiftBox size={[0.4, 0.35, 0.4]} color="#ffffff" ribbon="#e0115f" />
      </group>
      <group position={[0.22, 0.6, 0]} scale={0.6}>
        <GiftBox size={[0.35, 0.45, 0.35]} color="#30d158" ribbon="#ffd24a" />
      </group>
      <Wheels />
    </group>
  );
}

function Track({ sleepers }: { sleepers: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geom = useMemo(() => new THREE.BoxGeometry(0.16, 0.05, 0.9), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.9 }), []);
  useLayoutEffect(() => {
    {
      const m = ref.current;
      if (!m) return;
      const o = new THREE.Object3D();
      for (let i = 0; i < sleepers; i++) {
        const a = (i / sleepers) * Math.PI * 2;
        o.position.set(Math.cos(a) * TRACK_R, 0.03, Math.sin(a) * TRACK_R);
        o.rotation.set(0, -a, 0);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }, [sleepers]);
  return (
    <group>
      <instancedMesh ref={ref} args={[geom, mat, sleepers]} />
      {[-0.28, 0.28].map((o) => (
        <mesh key={o} rotation-x={Math.PI / 2} position-y={0.08}>
          <torusGeometry args={[TRACK_R + o, 0.03, 6, 128]} />
          <meshStandardMaterial color="#b8b8c8" metalness={1} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

function Train({ loco, wagon }: { loco?: string; wagon?: string }) {
  const ref = useRef<THREE.Group>(null);
  const cars = useMemo(() => ['loco', '#1e90ff', '#ffcc00', '#7b2ff7'], []);
  useFrame((_, dt) => {
    if (!ref.current) return;
    // tàu chạy nhanh lúc cây đang mọc rồi chậm dần
    const speed = 0.32 + (motion.grow < 1 ? 0.25 : 0);
    ref.current.rotation.y -= dt * speed;
  });
  return (
    <group ref={ref}>
      {cars.map((c, i) => {
        const a = -i * 0.24;
        return (
          <group key={i} position={[Math.cos(a) * TRACK_R, 0.05, Math.sin(a) * TRACK_R]} rotation-y={-a - Math.PI / 2}>
            {c === 'loco' ? (
              <WithModel url={loco} scale={0.7}>
                <Locomotive />
              </WithModel>
            ) : (
              <WithModel url={wagon} scale={0.7}>
                <Wagon color={c} />
              </WithModel>
            )}
          </group>
        );
      })}
    </group>
  );
}

/** Quà, nhà gỗ, tàu hoả quanh gốc. Có model Kenney thì dùng, không thì dựng bằng hình học. */
export function Scenery({ models, lowDetail }: { models: ModelManifest | null; lowDetail: boolean }) {
  return (
    <group>
      <Gifts models={models?.gifts ?? []} />
      <Train loco={models?.locomotive} wagon={models?.wagon} />
      <Track sleepers={lowDetail ? 48 : 90} />
      <Cabin url={models?.cabin} />
    </group>
  );
}
