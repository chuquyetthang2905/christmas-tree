/** Kiểm tra tài nguyên tuỳ chọn có tồn tại không (thiếu thì ẩn tính năng hoặc dùng phương án dựng bằng hình học). */
import { HOUSE_MODELS } from './scene/world';
import { YOUTUBE_ID } from './music';

export interface AssetInfo {
  /** URL file nhạc cục bộ, hoặc 'youtube' nếu dùng trình phát YouTube nhúng */
  music: string;
  gestureModel: boolean;
  /** model nhà GLB có sẵn: tên => URL */
  houses: Record<string, string>;
}

async function exists(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'HEAD', cache: 'no-cache', credentials: 'same-origin' });
    // Vite dev có thể trả index.html cho đường dẫn lạ
    return r.ok && !(r.headers.get('content-type') ?? '').includes('text/html');
  } catch {
    return false;
  }
}

export async function probeAssets(): Promise<AssetInfo> {
  const houseUrl = (n: string) => `/models/houses/${n}.glb`;
  const [music, gestureModel, ...houseOk] = await Promise.all([
    exists('/audio/music.mp3'),
    exists('/mediapipe/gesture_recognizer.task'),
    ...HOUSE_MODELS.map((n) => exists(houseUrl(n))),
  ]);
  const houses: Record<string, string> = {};
  HOUSE_MODELS.forEach((n, i) => {
    if (houseOk[i]) houses[n] = houseUrl(n);
  });
  return { music: music ? '/audio/music.mp3' : YOUTUBE_ID ? 'youtube' : '', gestureModel, houses };
}
