import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { dayAmount, motion } from '../motion';
import { MOON_DIR, SKY, SUN_DIR } from './Sky';

const SUN_COLOR = new THREE.Color('#fff1d6');
const MOON_COLOR = new THREE.Color('#9db4ff');
const HEMI_DAY_SKY = new THREE.Color('#bfe0ff');
const HEMI_DAY_GROUND = new THREE.Color('#f2f6ff');
const HEMI_NIGHT_SKY = new THREE.Color('#2a3f7a');
const HEMI_NIGHT_GROUND = new THREE.Color('#141c33');

/**
 * Ánh sáng thật duy nhất của cảnh (ngoài đèn ngôi sao):
 * 1 DirectionalLight (mặt trời/mặt trăng, đổ bóng 1024) + 1 HemisphereLight.
 * Đồng thời điều khiển sương mù, cường độ môi trường và tiến trình chuyển ngày/đêm 2 giây.
 */
export function DayNight({ shadows }: { shadows: boolean }) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const tmp = useMemo(() => ({ dir: new THREE.Vector3(), fog: new THREE.Color() }), []);

  useEffect(() => {
    scene.fog = new THREE.FogExp2(SKY.nightHorizon.getHex(), 0.011);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useEffect(() => {
    const s = sun.current;
    if (!s) return;
    scene.add(s.target);
    s.target.position.set(0, 2, 0);
    return () => {
      scene.remove(s.target);
    };
  }, [scene]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    // tiến trình tuyến tính trong 2 giây; dayAmount() làm mượt
    if (motion.day !== motion.dayTarget) {
      const step = dt / 2;
      motion.day = motion.dayTarget > motion.day ? Math.min(motion.dayTarget, motion.day + step) : Math.max(motion.dayTarget, motion.day - step);
    }
    const d = dayAmount();
    const s = sun.current;
    if (s) {
      tmp.dir.copy(MOON_DIR).lerp(SUN_DIR, d).normalize();
      s.position.copy(tmp.dir).multiplyScalar(45).add(s.target.position);
      s.color.copy(MOON_COLOR).lerp(SUN_COLOR, d);
      s.intensity = 0.8 + d * 1.8;
    }
    const h = hemi.current;
    if (h) {
      h.color.copy(HEMI_NIGHT_SKY).lerp(HEMI_DAY_SKY, d);
      h.groundColor.copy(HEMI_NIGHT_GROUND).lerp(HEMI_DAY_GROUND, d);
      h.intensity = 0.75 + d * 0.5;
    }
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(SKY.nightHorizon).lerp(SKY.dayHorizon, d);
      fog.density = 0.011 - d * 0.0035;
    }
    scene.environmentIntensity = 0.3 + d * 0.6;
  });

  return (
    <>
      <directionalLight
        ref={sun}
        castShadow={shadows}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-camera-near={1}
        shadow-camera-far={110}
      />
      <hemisphereLight ref={hemi} />
    </>
  );
}
