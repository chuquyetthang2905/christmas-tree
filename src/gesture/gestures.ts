/**
 * Nhận diện cử chỉ tay HOÀN TOÀN trên trình duyệt (MediaPipe wasm + model tự host, cùng domain).
 * Không có khung hình nào được gửi lên máy chủ.
 *
 * Camera 640×480, nhận diện ~20 lần/giây trong Web Worker (nếu trình duyệt không hỗ trợ thì chạy ở luồng chính).
 */
import type { HandIn } from './interpret';

export interface EngineHandlers {
  onHands: (hands: HandIn[], tSec: number) => void;
  onStatus: (s: string) => void;
}

const TARGET_MS = 50; // 20 FPS
const PROBE_MS = 6000;
const WASM_BASE = '/mediapipe/wasm';
const MODEL = '/mediapipe/gesture_recognizer.task';

interface Detector {
  /** gửi 1 khung hình; gọi lại onHands khi có kết quả. Trả false nếu đang bận. */
  push(video: HTMLVideoElement, t: number): boolean;
  close(): void;
  label: string;
  /** chạy thử 1 khung; false nếu quá lâu không có kết quả */
  probe?: (video: HTMLVideoElement) => Promise<boolean>;
}

async function workerDetector(onResult: (h: HandIn[], t: number) => void, want: 'GPU' | 'CPU'): Promise<Detector> {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined') {
    throw new Error('no-worker');
  }
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { name: 'gestures' });
  const delegate = await new Promise<string>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('worker-timeout')), 30000);
    worker.onerror = (e) => {
      window.clearTimeout(timer);
      reject(new Error(e.message || 'worker-error'));
    };
    worker.onmessage = (e) => {
      if (e.data.type === 'ready') {
        window.clearTimeout(timer);
        resolve(e.data.delegate);
      } else if (e.data.type === 'error') {
        window.clearTimeout(timer);
        reject(new Error(e.data.message));
      }
    };
    worker.postMessage({
      type: 'init',
      delegate: want,
      wasmBase: new URL(WASM_BASE, location.origin).href,
      model: new URL(MODEL, location.origin).href,
    });
  }).catch((e) => {
    worker.terminate();
    throw e;
  });

  let busy = false;
  let gotResult: (() => void) | null = null;
  worker.onmessage = (e) => {
    if (e.data.type !== 'result') return;
    busy = false;
    gotResult?.();
    onResult(e.data.hands, e.data.t);
  };
  const push = (video: HTMLVideoElement, t: number) => {
    if (busy) return false;
    busy = true;
    createImageBitmap(video)
      .then((bitmap) => worker.postMessage({ type: 'frame', bitmap, t }, [bitmap]))
      .catch(() => (busy = false));
    return true;
  };
  const close = () => {
    worker.postMessage({ type: 'close' });
    worker.terminate();
  };
  return {
    label: `Web Worker · ${delegate}`,
    push,
    close,
    // khung đầu tiên phải có kết quả trong PROBE_MS, nếu không (vd. GPU trong worker bị treo) thì bỏ worker này
    probe: (video) =>
      new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => {
          gotResult = null;
          resolve(false);
        }, PROBE_MS);
        gotResult = () => {
          window.clearTimeout(timer);
          gotResult = null;
          resolve(true);
        };
        push(video, performance.now());
      }),
  };
}

async function mainThreadDetector(onResult: (h: HandIn[], t: number) => void): Promise<Detector> {
  const [{ FilesetResolver, GestureRecognizer }, { pack }] = await Promise.all([import('@mediapipe/tasks-vision'), import('./pack')]);
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
  const create = (delegate: 'GPU' | 'CPU') =>
    GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  let delegate = 'GPU';
  let rec;
  try {
    rec = await create('GPU');
  } catch {
    delegate = 'CPU';
    rec = await create('CPU');
  }
  return {
    label: `Luồng chính · ${delegate}`,
    push(video, t) {
      onResult(pack(rec.recognizeForVideo(video, t)), t);
      return true;
    },
    close() {
      rec.close();
    },
  };
}

export async function startGestures(video: HTMLVideoElement, h: EngineHandlers): Promise<() => void> {
  let stopped = false;
  let stream: MediaStream | null = null;
  let detector: Detector | null = null;
  let raf = 0;

  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    detector?.close();
    detector = null;
  };

  const onResult = (hands: HandIn[], t: number) => {
    if (!stopped) h.onHands(hands, t / 1000);
  };

  try {
    h.onStatus('Đang xin quyền camera…');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
    });
    if (stopped) {
      stop();
      return stop;
    }
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();

    h.onStatus('Đang tải mô hình nhận diện…');
    // Ưu tiên Worker + GPU; nếu treo/lỗi thì Worker + CPU; cuối cùng là luồng chính
    for (const want of ['GPU', 'CPU'] as const) {
      try {
        const d = await workerDetector(onResult, want);
        if (stopped || (await d.probe!(video))) {
          detector = d;
          break;
        }
        d.close();
      } catch {
        /* thử cách tiếp theo */
      }
      if (stopped) break;
    }
    if (!detector && !stopped) detector = await mainThreadDetector(onResult);
    if (stopped || !detector) {
      stop();
      return stop;
    }
    h.onStatus(`Sẵn sàng (${detector.label})`);
  } catch (e) {
    stop();
    const name = (e as DOMException)?.name;
    throw new Error(
      name === 'NotAllowedError' ? 'Bạn đã từ chối quyền camera.' : name === 'NotFoundError' ? 'Không tìm thấy camera.' : 'Không khởi động được nhận diện cử chỉ.',
    );
  }

  // ~20 lần/giây; bỏ qua khung khi worker còn bận (không dồn hàng đợi)
  let last = 0;
  const loop = (now: number) => {
    if (stopped || !detector) return;
    raf = requestAnimationFrame(loop);
    if (now - last < TARGET_MS || video.readyState < 2 || document.hidden) return;
    if (detector.push(video, now)) last = now;
  };
  raf = requestAnimationFrame(loop);

  return stop;
}
