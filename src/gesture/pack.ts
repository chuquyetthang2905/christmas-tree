import type { GestureRecognizerResult } from '@mediapipe/tasks-vision';
import type { HandIn } from './interpret';

/** Rút gọn kết quả MediaPipe: tên cử chỉ + 4 mốc tay (cổ tay, đầu ngón cái, đầu ngón trỏ, gốc ngón giữa). */
export function pack(res: GestureRecognizerResult): HandIn[] {
  return res.landmarks.map((lm, i) => {
    const top = res.gestures[i]?.[0];
    return {
      cat: top?.categoryName ?? 'None',
      score: top?.score ?? 0,
      lm: [lm[0].x, lm[0].y, lm[4].x, lm[4].y, lm[8].x, lm[8].y, lm[9].x, lm[9].y],
    };
  });
}
