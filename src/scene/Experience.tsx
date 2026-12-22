import { Suspense, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, PerformanceMonitor, Stars } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { AssetInfo } from '../assets';
import type { Photo } from '../api';
import { motion } from '../motion';
import type { QualitySettings } from '../quality';
import { Fireworks } from './Fireworks';
import { Floor } from './Floor';
import { Ornaments } from './Ornaments';
import { Polaroids } from './Polaroids';
import { Ribbons } from './Ribbons';
import { Scenery } from './Scenery';
import { Snow } from './Snow';
import { Star } from './Star';
import { StringLights } from './StringLights';
import { TreeParticles } from './TreeParticles';

/** Cập nhật tiến trình mọc, tung/ghép, pháo hoa và xoay bằng cử chỉ. */
function Director({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    if (motion.growing && motion.grow < 1.05) motion.grow = Math.min(1.05, motion.grow + dt / 5.5);
    motion.scatter = THREE.MathUtils.damp(motion.scatter, motion.scatterTarget, 1.8, dt);
    if (Math.abs(motion.scatter - motion.scatterTarget) < 0.001) motion.scatter = motion.scatterTarget;
    if (motion.celebrate > 0) motion.celebrate = Math.max(0, motion.celebrate - dt);
    const c = controls.current;
    if (c && motion.spin !== 0) {
      c.setAzimuthalAngle(c.getAzimuthalAngle() + motion.spin * dt);
    }
  });
  return null;
}

function FallbackEnvironment() {
  // Không có HDRI: dựng môi trường phản chiếu bằng các tấm sáng (không tải gì từ mạng)
  return (
    <Environment resolution={64} frames={1}>
      <Lightformer form="ring" intensity={3} color="#ff6ad5" position={[0, 6, -10]} scale={6} />
      <Lightformer intensity={2} color="#6ab7ff" position={[-8, 3, 5]} scale={[10, 3, 1]} />
      <Lightformer intensity={3} color="#ffd36a" position={[8, 8, 4]} scale={4} />
      <Lightformer intensity={1} color="#30d158" position={[0, -4, 8]} scale={[12, 2, 1]} />
    </Environment>
  );
}

export interface ExperienceProps {
  q: QualitySettings;
  assets: AssetInfo;
  photos: Photo[];
  onSelectPhoto: (p: Photo) => void;
  onDecline: () => void;
}

export function Experience({ q, assets, photos, onSelectPhoto, onDecline }: ExperienceProps) {
  const controls = useRef<OrbitControlsImpl>(null);

  return (
    <>
      <color attach="background" args={['#04030c']} />
      <fog attach="fog" args={['#04030c', 32, 85]} />

      <PerformanceMonitor bounds={(r) => (r > 90 ? [50, 90] : [38, 58])} flipflops={3} onDecline={onDecline} />
      <Director controls={controls} />
      <OrbitControls
        ref={controls}
        makeDefault
        target={[0, 5, 0]}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={8}
        maxDistance={36}
        minPolarAngle={0.25}
        maxPolarAngle={1.52}
        autoRotate
        autoRotateSpeed={0.45}
        rotateSpeed={0.7}
      />

      {assets.hdri ? (
        <Suspense fallback={<FallbackEnvironment />}>
          <Environment files={assets.hdri} background backgroundIntensity={0.32} environmentIntensity={0.9} />
        </Suspense>
      ) : (
        <FallbackEnvironment />
      )}
      <Stars radius={90} depth={40} count={q.stars} factor={4} saturation={0.7} fade speed={0.6} />
      <ambientLight intensity={0.25} color="#7a7aff" />
      <directionalLight position={[8, 14, 6]} intensity={0.7} color="#c3d0ff" />

      <TreeParticles count={q.particles} />
      <StringLights count={q.lights} />
      <Ornaments count={q.ornaments} segments={q.sphereSegments} />
      <Ribbons segments={q.ribbonSegments} />
      <Star light={q.tier !== 'low'} />
      <Polaroids photos={photos} limit={q.polaroids} onSelect={onSelectPhoto} />
      <Scenery models={assets.models} lowDetail={q.tier === 'low'} />
      <Floor reflector={q.reflector} />
      <Snow count={q.snow} />
      <Fireworks bursts={q.fireworkBursts} perBurst={q.fireworkParticles} />

      {q.bloom && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <Bloom mipmapBlur intensity={1.05} luminanceThreshold={0.72} luminanceSmoothing={0.25} radius={0.72} />
          <Vignette offset={0.28} darkness={0.7} />
        </EffectComposer>
      )}
    </>
  );
}
