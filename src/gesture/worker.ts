/**
 * Web Worker nhận diện tay (classic worker, Vite đóng gói dạng IIFE).
 * Nhận ImageBitmap từ luồng chính, trả về tư thế + vài mốc tay. Không có dữ liệu nào rời khỏi trình duyệt.
 */
import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import { pack } from './pack';

interface Ctx {
  postMessage(m: unknown): void;
  onmessage: ((e: MessageEvent) => void) | null;
}
const ctx = self as unknown as Ctx;
let rec: GestureRecognizer | null = null;

ctx.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      const fileset = await FilesetResolver.forVisionTasks(m.wasmBase);
      const create = (delegate: 'GPU' | 'CPU') =>
        GestureRecognizer.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: m.model, delegate },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      let delegate: 'GPU' | 'CPU' = m.delegate === 'CPU' ? 'CPU' : 'GPU';
      try {
        rec = await create(delegate);
      } catch (err) {
        if (delegate === 'CPU') throw err;
        delegate = 'CPU';
        rec = await create('CPU');
      }
      ctx.postMessage({ type: 'ready', delegate });
    } catch (err) {
      ctx.postMessage({ type: 'error', message: String(err) });
    }
  } else if (m.type === 'frame') {
    const bmp = m.bitmap as ImageBitmap;
    try {
      const hands = rec ? pack(rec.recognizeForVideo(bmp, m.t)) : [];
      ctx.postMessage({ type: 'result', hands, t: m.t });
    } catch (err) {
      ctx.postMessage({ type: 'result', hands: [], t: m.t, error: String(err) });
    } finally {
      bmp.close();
    }
  } else if (m.type === 'close') {
    rec?.close();
    rec = null;
  }
};
