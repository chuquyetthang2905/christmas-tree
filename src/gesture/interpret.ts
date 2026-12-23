/**
 * Diễn giải cử chỉ từ kết quả MediaPipe (thuần logic, không phụ thuộc DOM => test được bằng Node).
 *
 * - Cử chỉ rời rạc (chụm, ✌️, 👍, ☝️, ✊) phải GIỮ ~0.3 s mới kích hoạt, bắn 1 lần cho tới khi đổi tư thế,
 *   kèm thời gian chờ (cooldown) để không bắn lặp.
 * - Toạ độ được làm mượt (EMA) và lật gương (x = 1 − x) để khớp với hình xem trước.
 * - Vuốt = di chuyển nhanh (> 0.28 khung hình trong 0.3 s); xoay = bàn tay mở di chuyển chậm.
 * - Hai tay => zoom theo khoảng cách giữa hai tay.
 */

export type Pose = 'palm' | 'fist' | 'victory' | 'thumbup' | 'point' | 'pinch' | 'other' | 'none' | 'zoom';
export type SwipeDir = 'left' | 'right' | 'up' | 'down';
export type Action =
  | { type: 'pinch' }
  | { type: 'victory' }
  | { type: 'thumbup' }
  | { type: 'point' }
  | { type: 'fist' }
  | { type: 'swipe'; dir: SwipeDir };

/** Một bàn tay: tên cử chỉ MediaPipe, độ tin cậy, mốc [x0,y0, x4,y4, x8,y8, x9,y9] (cổ tay, đầu ngón cái, đầu ngón trỏ, gốc ngón giữa). */
export interface HandIn {
  cat: string;
  score: number;
  lm: number[];
}

export interface Output {
  actions: Action[];
  /** độ dời (đơn vị khung hình 0..1) để xoay cảnh trong frame này */
  rotate: [number, number];
  /** hệ số zoom nhân trong frame này (1 = không đổi; > 1 = lại gần) */
  zoom: number;
  pose: Pose;
  /** tiến độ giữ cử chỉ 0..1 */
  progress: number;
  hands: number;
}

export const HOLD = 0.3;
const COOLDOWN = 1.0;
const GLOBAL_COOLDOWN = 0.5;
const GRACE = 0.12;
const SWIPE_WINDOW = 0.3;
const SWIPE_DIST = 0.28;
const SWIPE_COOLDOWN = 0.8;
const ROTATE_MAX_SPEED = 0.9;
const EMA = 0.5;

const DISCRETE: Partial<Record<Pose, Action['type']>> = {
  pinch: 'pinch',
  victory: 'victory',
  thumbup: 'thumbup',
  point: 'point',
  fist: 'fist',
};

export function classify(h: HandIn): Pose {
  const [x0, y0, x4, y4, x8, y8, x9, y9] = h.lm;
  const size = Math.hypot(x9 - x0, y9 - y0) || 1e-3;
  const pinchRatio = Math.hypot(x8 - x4, y8 - y4) / size;
  const confident = h.score >= 0.55;
  if (confident && h.cat === 'Closed_Fist') return 'fist';
  if (pinchRatio < 0.3 && h.cat !== 'Open_Palm' && h.cat !== 'Closed_Fist') return 'pinch';
  if (!confident) return 'other';
  switch (h.cat) {
    case 'Open_Palm':
      return 'palm';
    case 'Victory':
      return 'victory';
    case 'Thumb_Up':
      return 'thumbup';
    case 'Pointing_Up':
      return 'point';
    default:
      return 'other';
  }
}

export class GestureInterpreter {
  private sm: number[][] = []; // toạ độ đã làm mượt theo từng tay (sắp theo x)
  private hist: { t: number; x: number; y: number }[] = [];
  private lastSwipe = -1e9;
  private noRotateUntil = 0;
  private prevC: [number, number] | null = null;
  private prevT = 0;
  private prevZoomD: number | null = null;
  private holdPose: Pose = 'none';
  private holdStart = 0;
  private fired = false;
  private seenOther = -1; // thời điểm tư thế khác bắt đầu (cho phép rung ngắn)
  private cooldown: Record<string, number> = {};
  private globalCd = 0;

  reset() {
    this.sm = [];
    this.hist = [];
    this.prevC = null;
    this.prevZoomD = null;
    this.holdPose = 'none';
    this.fired = false;
    this.seenOther = -1;
  }

  update(rawHands: HandIn[], t: number): Output {
    const out: Output = { actions: [], rotate: [0, 0], zoom: 1, pose: 'none', progress: 0, hands: rawHands.length };
    if (rawHands.length === 0) {
      this.reset();
      return out;
    }
    // lật gương + sắp theo x để giữ đúng thứ tự tay giữa các frame
    const hands = rawHands
      .map((h) => ({ ...h, lm: h.lm.map((v, i) => (i % 2 === 0 ? 1 - v : v)) }))
      .sort((a, b) => a.lm[6] - b.lm[6]);
    if (this.sm.length !== hands.length) this.sm = hands.map((h) => h.lm.slice());
    else hands.forEach((h, k) => h.lm.forEach((v, i) => (this.sm[k][i] += (v - this.sm[k][i]) * EMA)));

    // ---- hai tay: zoom ----
    if (hands.length >= 2) {
      const a = this.sm[0];
      const b = this.sm[1];
      const d = Math.hypot(a[6] - b[6], a[7] - b[7]);
      if (this.prevZoomD !== null && Math.abs(d - this.prevZoomD) > 0.004) out.zoom = d / this.prevZoomD;
      if (this.prevZoomD === null || out.zoom !== 1) this.prevZoomD = d;
      out.pose = 'zoom';
      this.holdPose = 'none';
      this.fired = false;
      this.hist = [];
      this.prevC = null;
      return out;
    }
    this.prevZoomD = null;

    const lm = this.sm[0];
    const cx = lm[6];
    const cy = lm[7];
    const pose = classify({ ...hands[0], lm });

    // ---- tư thế ổn định (chịu được rung 1–2 frame) ----
    if (pose !== this.holdPose) {
      if (this.seenOther < 0) this.seenOther = t;
      if (t - this.seenOther >= GRACE || this.holdPose === 'none') {
        this.holdPose = pose;
        this.holdStart = t;
        this.fired = false;
        this.seenOther = -1;
      }
    } else this.seenOther = -1;
    const stable = this.holdPose;
    const held = t - this.holdStart;
    out.pose = stable;
    out.progress = Math.min(1, held / HOLD);

    // ---- vuốt (bàn tay mở hoặc tư thế bất kỳ trừ nắm/chụm) ----
    if (stable !== 'fist' && stable !== 'pinch') {
      this.hist.push({ t, x: cx, y: cy });
      while (this.hist.length && t - this.hist[0].t > SWIPE_WINDOW) this.hist.shift();
      const o = this.hist[0];
      const dx = cx - o.x;
      const dy = cy - o.y;
      if (t - this.lastSwipe > SWIPE_COOLDOWN) {
        let dir: SwipeDir | null = null;
        if (Math.abs(dx) > SWIPE_DIST && Math.abs(dx) > 1.8 * Math.abs(dy)) dir = dx < 0 ? 'left' : 'right';
        else if (Math.abs(dy) > SWIPE_DIST && Math.abs(dy) > 1.8 * Math.abs(dx)) dir = dy < 0 ? 'up' : 'down';
        if (dir) {
          out.actions.push({ type: 'swipe', dir });
          this.lastSwipe = t;
          this.noRotateUntil = t + 0.5;
          this.hist = [];
        }
      }
    } else this.hist = [];

    // ---- xoay: bàn tay mở đã giữ đủ lâu, di chuyển chậm ----
    if (this.prevC && stable === 'palm' && held >= HOLD && t >= this.noRotateUntil) {
      const dt = Math.max(t - this.prevT, 1e-3);
      const vx = cx - this.prevC[0];
      const vy = cy - this.prevC[1];
      if (Math.hypot(vx, vy) / dt < ROTATE_MAX_SPEED && Math.hypot(vx, vy) > 0.002) out.rotate = [vx, vy];
    }
    this.prevC = [cx, cy];
    this.prevT = t;

    // ---- cử chỉ rời rạc: giữ HOLD giây, bắn 1 lần ----
    const act = DISCRETE[stable];
    if (act && !this.fired && held >= HOLD && t >= (this.cooldown[act] ?? 0) && t >= this.globalCd) {
      this.fired = true;
      this.cooldown[act] = t + COOLDOWN;
      this.globalCd = t + GLOBAL_COOLDOWN;
      out.actions.push({ type: act } as Action);
    }
    return out;
  }
}
