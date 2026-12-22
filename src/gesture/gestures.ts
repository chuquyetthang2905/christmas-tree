/**
 * Nhận diện cử chỉ tay HOÀN TOÀN trên trình duyệt (MediaPipe wasm + model tự host).
 * Không có khung hình nào được gửi lên máy chủ.
 * Xoè tay = tung, nắm tay = ghép, ✌️ = pháo hoa, đưa tay trái/phải = xoay cây.
 */
import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

export type GestureName = 'open' | 'fist' | 'victory' | 'none';

export interface GestureHandlers {
  onGesture: (g: GestureName) => void;
  onMove: (x: number | null) => void; // 0..1 (đã lật gương), null khi không thấy tay
  onStatus: (s: string) => void;
}

export async function startGestures(video: HTMLVideoElement, h: GestureHandlers): Promise<() => void> {
  let stopped = false;
  let stream: MediaStream | null = null;
  let recognizer: GestureRecognizer | null = null;
  let raf = 0;

  const stop = () => {
    stopped = true;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
    recognizer?.close();
    recognizer = null;
  };

  try {
    h.onStatus('Đang xin quyền camera…');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 24, max: 30 } },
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
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    const create = (delegate: 'GPU' | 'CPU') =>
      GestureRecognizer.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/mediapipe/gesture_recognizer.task', delegate },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });
    try {
      recognizer = await create('GPU');
    } catch {
      recognizer = await create('CPU');
    }
    if (stopped) {
      stop();
      return stop;
    }
    h.onStatus('Sẵn sàng: xoè tay để tung, nắm tay để ghép');
  } catch (e) {
    stop();
    const name = (e as DOMException)?.name;
    throw new Error(
      name === 'NotAllowedError' ? 'Bạn đã từ chối quyền camera.' : name === 'NotFoundError' ? 'Không tìm thấy camera.' : 'Không khởi động được nhận diện cử chỉ.',
    );
  }

  // Chạy ~15 lần/giây, cần 3 khung liên tiếp giống nhau mới đổi trạng thái (chống rung)
  let last = 0;
  let candidate: GestureName = 'none';
  let streak = 0;
  let current: GestureName = 'none';
  const loop = (now: number) => {
    if (stopped || !recognizer) return;
    raf = requestAnimationFrame(loop);
    if (now - last < 66 || video.readyState < 2) return;
    last = now;
    const res = recognizer.recognizeForVideo(video, now);
    const top = res.gestures[0]?.[0];
    let g: GestureName = 'none';
    if (top && top.score > 0.6) {
      if (top.categoryName === 'Open_Palm') g = 'open';
      else if (top.categoryName === 'Closed_Fist') g = 'fist';
      else if (top.categoryName === 'Victory') g = 'victory';
    }
    if (g === candidate) streak++;
    else {
      candidate = g;
      streak = 1;
    }
    if (streak === 3 && g !== current) {
      current = g;
      if (g !== 'none') h.onGesture(g);
    }
    const lm = res.landmarks[0];
    h.onMove(lm ? 1 - lm[9].x : null);
  };
  raf = requestAnimationFrame(loop);

  return stop;
}
