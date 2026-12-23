// Chạy: node --test tests/gesture.test.mjs   (Node ≥ 22.6, tự bỏ kiểu TypeScript)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, GestureInterpreter } from '../src/gesture/interpret.ts';

// bàn tay ở (x, y) (toạ độ ảnh gốc, chưa lật gương); pinch = đầu ngón cái chạm đầu ngón trỏ
const hand = (cat, x = 0.5, y = 0.5, { score = 0.9, pinch = false } = {}) => ({
  cat,
  score,
  lm: [x, y + 0.2, x - 0.05, y, pinch ? x - 0.04 : x + 0.06, pinch ? y + 0.005 : y - 0.12, x, y],
});

function run(it, frames, fps = 20, t0 = 0) {
  const all = [];
  for (let i = 0; i < frames.length; i++) all.push(it.update(frames[i], t0 + i / fps));
  return all;
}
const actions = (outs) => outs.flatMap((o) => o.actions);

test('phân loại tư thế', () => {
  assert.equal(classify(hand('Open_Palm')), 'palm');
  assert.equal(classify(hand('Closed_Fist')), 'fist');
  assert.equal(classify(hand('Victory')), 'victory');
  assert.equal(classify(hand('Thumb_Up')), 'thumbup');
  assert.equal(classify(hand('Pointing_Up')), 'point');
  assert.equal(classify(hand('None', 0.5, 0.5, { pinch: true })), 'pinch');
  assert.equal(classify(hand('Victory', 0.5, 0.5, { score: 0.3 })), 'other');
});

test('phải giữ ~0.3 s mới kích hoạt, chỉ bắn 1 lần', () => {
  const it = new GestureInterpreter();
  const short = run(it, Array(5).fill([hand('Victory')])); // 0.2 s
  assert.equal(actions(short).length, 0);
  const it2 = new GestureInterpreter();
  const long = run(it2, Array(40).fill([hand('Victory')])); // 2 s
  assert.deepEqual(actions(long), [{ type: 'victory' }]);
});

test('rung 1 frame không làm mất tiến độ giữ', () => {
  const it = new GestureInterpreter();
  const f = Array(10).fill([hand('Thumb_Up')]);
  f[3] = [hand('None', 0.5, 0.5, { score: 0.2 })];
  assert.deepEqual(actions(run(it, f)), [{ type: 'thumbup' }]);
});

test('cooldown: đổi tư thế rồi quay lại ngay không bắn lặp', () => {
  const it = new GestureInterpreter();
  const f = [...Array(8).fill([hand('Thumb_Up')]), ...Array(4).fill([hand('Open_Palm')]), ...Array(8).fill([hand('Thumb_Up')])];
  assert.equal(actions(run(it, f)).filter((a) => a.type === 'thumbup').length, 1);
});

test('vuốt trái/phải/lên/xuống (đã lật gương)', () => {
  const sweep = (from, to, axis) =>
    Array.from({ length: 6 }, (_, i) => {
      const v = from + ((to - from) * i) / 5;
      return [axis === 'x' ? hand('Open_Palm', v, 0.5) : hand('Open_Palm', 0.5, v)];
    });
  // tay đi sang phải trong ảnh gốc = sang trái trên màn hình (gương)
  assert.deepEqual(actions(run(new GestureInterpreter(), sweep(0.3, 0.75, 'x'))), [{ type: 'swipe', dir: 'left' }]);
  assert.deepEqual(actions(run(new GestureInterpreter(), sweep(0.75, 0.3, 'x'))), [{ type: 'swipe', dir: 'right' }]);
  assert.deepEqual(actions(run(new GestureInterpreter(), sweep(0.8, 0.3, 'y'))), [{ type: 'swipe', dir: 'up' }]);
  assert.deepEqual(actions(run(new GestureInterpreter(), sweep(0.3, 0.8, 'y'))), [{ type: 'swipe', dir: 'down' }]);
});

test('bàn tay mở di chuyển chậm => xoay, không vuốt', () => {
  const it = new GestureInterpreter();
  const f = Array.from({ length: 40 }, (_, i) => [hand('Open_Palm', 0.4 + i * 0.004, 0.5)]);
  const outs = run(it, f);
  assert.equal(actions(outs).length, 0);
  const total = outs.reduce((s, o) => s + o.rotate[0], 0);
  assert.ok(total < -0.05, `xoay theo x (gương) ${total}`);
});

test('hai tay ra xa => zoom > 1', () => {
  const it = new GestureInterpreter();
  const f = Array.from({ length: 20 }, (_, i) => [hand('Open_Palm', 0.4 - i * 0.008), hand('Open_Palm', 0.6 + i * 0.008)]);
  const outs = run(it, f);
  const z = outs.reduce((p, o) => p * o.zoom, 1);
  assert.ok(z > 1.5, `zoom ${z}`);
  assert.equal(outs.at(-1).pose, 'zoom');
  assert.equal(actions(outs).length, 0);
});

test('mất tay thì đặt lại trạng thái', () => {
  const it = new GestureInterpreter();
  run(it, Array(4).fill([hand('Closed_Fist')]));
  const o = it.update([], 1);
  assert.equal(o.pose, 'none');
  assert.deepEqual(actions(run(it, Array(3).fill([hand('Closed_Fist')]), 20, 2)), []);
});
