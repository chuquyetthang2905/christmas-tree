export type Tier = 'low' | 'medium' | 'high';

export interface QualitySettings {
  tier: Tier;
  particles: number;
  lights: number;
  ornaments: number;
  snow: number;
  stars: number;
  polaroids: number;
  fireworkBursts: number;
  fireworkParticles: number;
  dpr: [number, number];
  bloom: boolean;
  reflector: boolean;
  ribbonSegments: number;
  sphereSegments: number;
}

export const QUALITY: Record<Tier, QualitySettings> = {
  high: {
    tier: 'high', particles: 22000, lights: 320, ornaments: 150, snow: 2600, stars: 4000, polaroids: 60,
    fireworkBursts: 8, fireworkParticles: 220, dpr: [1, 2], bloom: true, reflector: true, ribbonSegments: 600, sphereSegments: 24,
  },
  medium: {
    tier: 'medium', particles: 13000, lights: 220, ornaments: 100, snow: 1400, stars: 2500, polaroids: 40,
    fireworkBursts: 6, fireworkParticles: 150, dpr: [1, 1.5], bloom: true, reflector: false, ribbonSegments: 360, sphereSegments: 16,
  },
  low: {
    tier: 'low', particles: 6000, lights: 140, ornaments: 60, snow: 600, stars: 1200, polaroids: 24,
    fireworkBursts: 3, fireworkParticles: 90, dpr: [1, 1], bloom: false, reflector: false, ribbonSegments: 200, sphereSegments: 12,
  },
};

export const lowerTier = (t: Tier): Tier => (t === 'high' ? 'medium' : 'low');

/** Đoán cấp máy ban đầu; khi chạy sẽ tự giảm thêm nếu FPS thấp. */
export function detectTier(): Tier {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'low' || q === 'medium' || q === 'high') return q;

  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency || 4;
  const mem = nav.deviceMemory ?? 4;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (coarse && navigator.maxTouchPoints > 1);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let software = false;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    software = /swiftshader|llvmpipe|software|basic render/i.test(renderer);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    return 'low';
  }

  if (software || cores <= 2 || mem <= 2 || reduced) return 'low';
  if (mobile) return cores >= 8 && mem >= 6 ? 'medium' : cores >= 6 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}
