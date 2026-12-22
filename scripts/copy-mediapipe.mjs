// Chép wasm MediaPipe từ node_modules vào public/ để tự host (không dùng CDN).
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const src = join('node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const dst = join('public', 'mediapipe', 'wasm');
mkdirSync(dst, { recursive: true });
for (const f of readdirSync(src)) {
  if (!/^vision_wasm_(module_)?internal\.(js|wasm)$/.test(f)) continue;
  cpSync(join(src, f), join(dst, f));
  console.log('copied', f);
}
