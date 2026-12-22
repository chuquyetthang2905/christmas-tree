/** Kiểm tra tài nguyên tuỳ chọn có tồn tại không (thiếu thì dùng phương án dựng bằng hình học). */
export interface ModelManifest {
  gifts?: string[];
  cabin?: string;
  locomotive?: string;
  wagon?: string;
}

export interface AssetInfo {
  hdri: string | null;
  music: string | null;
  gestureModel: boolean;
  models: ModelManifest | null;
}

const SAFE_FILE = /^[a-zA-Z0-9._-]+\.glb$/;

async function exists(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-cache', credentials: 'same-origin' });
    // Vite dev có thể trả index.html cho đường dẫn lạ
    return r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
}

async function loadManifest(): Promise<ModelManifest | null> {
  try {
    const r = await fetch('/models/manifest.json', { cache: 'no-cache' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    const m = (await r.json()) as ModelManifest;
    const clean = (f?: string) => (typeof f === 'string' && SAFE_FILE.test(f) ? `/models/${f}` : undefined);
    const out: ModelManifest = {
      gifts: Array.isArray(m.gifts) ? m.gifts.map(clean).filter((x): x is string => !!x).slice(0, 12) : undefined,
      cabin: clean(m.cabin),
      locomotive: clean(m.locomotive),
      wagon: clean(m.wagon),
    };
    // chỉ giữ file thật sự tồn tại
    const check = async (u?: string) => (u && (await exists(u)) ? u : undefined);
    out.cabin = await check(out.cabin);
    out.locomotive = await check(out.locomotive);
    out.wagon = await check(out.wagon);
    if (out.gifts) out.gifts = (await Promise.all(out.gifts.map(check))).filter((x): x is string => !!x);
    return out;
  } catch {
    return null;
  }
}

export async function probeAssets(): Promise<AssetInfo> {
  const [hdri, music, gestureModel, models] = await Promise.all([
    exists('/hdri/night_1k.hdr'),
    exists('/audio/music.mp3'),
    exists('/mediapipe/gesture_recognizer.task'),
    loadManifest(),
  ]);
  return { hdri: hdri ? '/hdri/night_1k.hdr' : null, music: music ? '/audio/music.mp3' : null, gestureModel, models };
}
