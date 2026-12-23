import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode, type BloomEffect } from 'postprocessing';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { Photo } from '../api';
import { motion, nightAmount } from '../motion';
import type { QualitySettings } from '../quality';
import { DayNight } from './DayNight';
import { Fireworks } from './Fireworks';
import { Photos } from './Photos';
import { Santa } from './Santa';
import { Snowmen } from './Snowmen';
import { SkyFloaters } from './SkyFloaters';
import { Sky } from './Sky';
import { Snow } from './Snow';
import { Star } from './Star';
import { Terrain } from './Terrain';
import { Tree } from './Tree';
import { Village } from './Village';

const tmpDir = new THREE.Vector3();

/** Cập nhật tiến trình mọc, tung/ghép, pháo hoa và xoay bằng cử chỉ. */
function Director({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    if (motion.growing && motion.grow < 1.05) motion.grow = Math.min(1.05, motion.grow + dt / 5.5);
    motion.scatter = THREE.MathUtils.damp(motion.scatter, motion.scatterTarget, 1.8, dt);
    if (Math.abs(motion.scatter - motion.scatterTarget) < 0.001) motion.scatter = motion.scatterTarget;
    if (motion.celebrate > 0) motion.celebrate = Math.max(0, motion.celebrate - dt);
    const c = controls.current;
    if (c && motion.spin !== 0) c.setAzimuthalAngle(c.getAzimuthalAngle() + motion.spin * dt);
    // cử chỉ: bàn tay mở di chuyển => xoay; hai tay xa/gần => zoom
    if (c && (motion.orbitX !== 0 || motion.orbitY !== 0)) {
      c.setAzimuthalAngle(c.getAzimuthalAngle() - motion.orbitX * Math.PI * 1.3);
      c.setPolarAngle(THREE.MathUtils.clamp(c.getPolarAngle() - motion.orbitY * 1.6, c.minPolarAngle, c.maxPolarAngle));
      motion.orbitX = 0;
      motion.orbitY = 0;
    }
    if (c && motion.zoom !== 1) {
      const cam = c.object;
      tmpDir.subVectors(cam.position, c.target);
      const d = THREE.MathUtils.clamp(tmpDir.length() / motion.zoom, c.minDistance, c.maxDistance);
      cam.position.copy(c.target).addScaledVector(tmpDir.normalize(), d);
      motion.zoom = 1;
      c.update();
    }
  });
  return null;
}

/** Biên dịch toàn bộ shader trước, báo sẵn sàng sau vài frame (tránh giật khi bấm Mở quà). */
function SceneReady({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  const frames = useRef(0);
  const done = useRef(false);
  useEffect(() => {
    gl.compile(scene, camera);
  }, [gl, scene, camera]);
  useFrame(() => {
    if (done.current) return;
    if (++frames.current >= 3) {
      done.current = true;
      onReady();
    }
  });
  return null;
}

/**
 * Bloom: đêm 0.7 / ngưỡng 0.85 (đèn, sao, cửa sổ, dải sáng);
 * ngày 0.45 / ngưỡng cao 2.0 => chỉ dải sáng và ánh kim lấp lánh của cây toả sáng, tuyết không bị loá.
 */
function Post() {
  const bloom = useRef<BloomEffect>(null);
  useFrame(() => {
    const b = bloom.current;
    if (!b) return;
    const n = nightAmount();
    b.intensity = 0.45 + 0.25 * n;
    b.luminanceMaterial.threshold = 2.0 - 1.15 * n;
  });
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom ref={bloom} mipmapBlur intensity={0.7} luminanceThreshold={0.85} luminanceSmoothing={0.08} radius={0.6} />
      <Vignette offset={0.3} darkness={0.5} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

export interface ExperienceProps {
  q: QualitySettings;
  photos: Photo[];
  /** model nhà GLB có sẵn */
  houses: Record<string, string>;
  onSelectPhoto: (p: Photo, x: number, y: number) => void;
  onDecline: () => void;
  onReady: () => void;
}

export function Experience({ q, houses, photos, onSelectPhoto, onDecline, onReady }: ExperienceProps) {
  const controls = useRef<OrbitControlsImpl>(null);

  return (
    <>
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
        maxDistance={52}
        minPolarAngle={0.25}
        maxPolarAngle={1.47}
        autoRotate
        autoRotateSpeed={0.35}
        rotateSpeed={0.7}
      />

      {/* Môi trường phản chiếu dựng 1 lần bằng tấm sáng (không tải gì từ mạng) */}
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={1.2} color="#dfeaff" position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
        <Lightformer intensity={1.5} color="#ffe2b0" position={[-10, 4, -6]} scale={[8, 4, 1]} />
        <Lightformer intensity={1} color="#a9c8ff" position={[10, 3, 6]} scale={[8, 3, 1]} />
      </Environment>
      <Sky aurora={q.aurora} />
      <DayNight shadows={q.shadows} />

      <Tree foliage={q.foliage} lights={q.lights} ornaments={q.ornaments} sparkles={q.sparkles} shadows={q.shadows} />
      <Star light={q.tier !== 'low'} />
      <Photos photos={photos} limit={q.photos} onSelect={onSelectPhoto} />
      <Santa reindeer={q.reindeer} trail={q.trail} shadows={q.shadows} />
      <Snowmen count={q.snowmen} shadows={q.shadows} />
      <SkyFloaters lanterns={q.lanterns} />
      <Terrain
        segments={q.terrainSegments}
        mountainSegments={q.mountainSegments}
        forest={q.forest}
        iceSpikes={q.iceSpikes}
        reflector={q.lakeReflector}
        shadows={q.shadows}
      />
      <Village count={q.houses} smokePerHouse={q.smokePerHouse} shadows={q.shadows} models={houses} />
      <Snow count={q.snow} />
      <Fireworks bursts={q.fireworkBursts} perBurst={q.fireworkParticles} />

      {q.bloom && <Post />}
      <SceneReady onReady={onReady} />
    </>
  );
}
