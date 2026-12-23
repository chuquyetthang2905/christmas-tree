export type Tier = 'low' | 'medium' | 'high';

export interface QualitySettings {
  tier: Tier;
  /** pixelRatio tối đa 1.5 */
  dpr: [number, number];
  shadows: boolean;
  bloom: boolean;
  lakeReflector: boolean;
  aurora: boolean;
  terrainSegments: number;
  mountainSegments: number;
  forest: number;
  iceSpikes: number;
  /** số hạt tán lá */
  foliage: number;
  lights: number;
  ornaments: number;
  /** hạt lấp lánh bạc quanh cây */
  sparkles: number;
  /** đèn trời bay lên ban đêm */
  lanterns: number;
  snow: number;
  houses: number;
  smokePerHouse: number;
  snowmen: number;
  reindeer: number;
  trail: number;
  photos: number;
  fireworkBursts: number;
  fireworkParticles: number;
}

export const QUALITY: Record<Tier, QualitySettings> = {
  high: {
    tier: 'high', dpr: [1, 1.5], shadows: true, bloom: true, lakeReflector: true, aurora: true,
    terrainSegments: 150, mountainSegments: 200, forest: 300, iceSpikes: 56, foliage: 16000,
    lights: 260, ornaments: 96, sparkles: 260, lanterns: 36, snow: 2200,
    houses: 6, smokePerHouse: 36, snowmen: 4, reindeer: 6, trail: 420, photos: 60,
    fireworkBursts: 6, fireworkParticles: 160,
  },
  medium: {
    tier: 'medium', dpr: [1, 1.25], shadows: true, bloom: true, lakeReflector: false, aurora: true,
    terrainSegments: 110, mountainSegments: 140, forest: 190, iceSpikes: 40, foliage: 11000,
    lights: 200, ornaments: 78, sparkles: 160, lanterns: 24, snow: 1200,
    houses: 6, smokePerHouse: 24, snowmen: 4, reindeer: 6, trail: 300, photos: 40,
    fireworkBursts: 4, fireworkParticles: 120,
  },
  low: {
    tier: 'low', dpr: [0.75, 1], shadows: false, bloom: false, lakeReflector: false, aurora: false,
    terrainSegments: 70, mountainSegments: 96, forest: 100, iceSpikes: 24, foliage: 7000,
    lights: 140, ornaments: 54, sparkles: 90, lanterns: 14, snow: 500,
    houses: 4, smokePerHouse: 14, snowmen: 3, reindeer: 4, trail: 160, photos: 24,
    fireworkBursts: 2, fireworkParticles: 80,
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
  if (mobile) return cores >= 8 && mem >= 6 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}
