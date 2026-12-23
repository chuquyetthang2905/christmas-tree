// Kiểm thử tích hợp: node --test server/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const PORT = 3999;
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(join(tmpdir(), 'xmas-test-'));
let proc;

const H = { 'X-Requested-With': 'xmas', 'Content-Type': 'application/json' };
const login = (code) => fetch(`${BASE}/api/login`, { method: 'POST', headers: H, body: JSON.stringify({ code }) });
const cookieOf = (res) => res.headers.get('set-cookie')?.split(';')[0];

before(async () => {
  proc = spawn(process.execPath, ['server/index.mjs'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DATA_DIR: dataDir,
      VIEW_CODE: 'view-123456',
      ADMIN_CODE: 'admin-1234567890',
      SESSION_SECRET: 'x'.repeat(40),
      COOKIE_SECURE: 'false',
      TRUST_PROXY: '0',
      RECIPIENT_NAME: 'Test',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((resolve) => proc.stdout.on('data', (d) => String(d).includes('listening') && resolve()));
});

after(() => {
  proc?.kill();
  rmSync(dataDir, { recursive: true, force: true });
});

test('header bảo mật & CSP', async () => {
  const r = await fetch(`${BASE}/healthz`);
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /frame-src https:\/\/www\.youtube-nocookie\.com/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('API cần đăng nhập', async () => {
  assert.equal((await fetch(`${BASE}/api/me`)).status, 401);
  assert.equal((await fetch(`${BASE}/api/photos`)).status, 401);
});

test('POST thiếu header chống CSRF bị chặn', async () => {
  const r = await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"code":"x"}' });
  assert.equal(r.status, 403);
  const r2 = await fetch(`${BASE}/api/login`, { method: 'POST', headers: { ...H, Origin: 'https://evil.example' }, body: '{"code":"x"}' });
  assert.equal(r2.status, 403);
});

test('mã xem: xem được, không upload/xoá được', async () => {
  const r = await login('view-123456');
  assert.equal(r.status, 200);
  const c = cookieOf(r);
  assert.match(c, /^xmas=/);
  assert.match(r.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(r.headers.get('set-cookie'), /SameSite=Strict/i);
  const me = await (await fetch(`${BASE}/api/me`, { headers: { cookie: c } })).json();
  assert.equal(me.role, 'viewer');
  assert.equal(me.name, 'Test');
  const fd = new FormData();
  fd.append('photo', new Blob([Buffer.alloc(100)]), 'a.jpg');
  const up = await fetch(`${BASE}/api/photos`, { method: 'POST', headers: { cookie: c, 'X-Requested-With': 'xmas' }, body: fd });
  assert.equal(up.status, 403);
});

test('cookie bị sửa thì bị từ chối', async () => {
  const c = cookieOf(await login('view-123456'));
  const [name, val] = c.split('=');
  const [payload, sig] = val.split('.');
  const forged = Buffer.from(JSON.stringify({ r: 'admin', e: 9999999999, f: 'x' })).toString('base64url');
  assert.equal((await fetch(`${BASE}/api/me`, { headers: { cookie: `${name}=${forged}.${sig}` } })).status, 401);
  assert.equal((await fetch(`${BASE}/api/me`, { headers: { cookie: `${name}=${payload}.AAAA` } })).status, 401);
});

let admin;
test('admin upload: kiểm tra nội dung, xoay EXIF, xoá metadata, tên ngẫu nhiên', async () => {
  admin = cookieOf(await login('admin-1234567890'));
  // Ảnh 400x200 gắn EXIF Orientation=6 (xoay 90°) + metadata
  const jpg = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#c00' } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExif({ IFD0: { Copyright: 'SECRET-OWNER', Make: 'PhoneCo' } })
    .toBuffer();
  assert.ok((await sharp(jpg).metadata()).exif, 'ảnh gốc phải có EXIF');

  const fd = new FormData();
  fd.append('message', 'Yêu <b>em</b>\u202E');
  fd.append('photo', new Blob([jpg], { type: 'image/jpeg' }), '../../etc/passwd.jpg');
  const r = await fetch(`${BASE}/api/photos`, { method: 'POST', headers: { cookie: admin, 'X-Requested-With': 'xmas' }, body: fd });
  assert.equal(r.status, 201);
  const { photo } = await r.json();
  assert.match(photo.id, /^[a-f0-9]{32}$/);
  assert.equal(photo.message, 'Yêu <b>em</b>'); // ký tự điều khiển hướng bị loại; HTML được React escape khi hiển thị
  assert.equal(photo.w, 200); // đã xoay theo EXIF: 400x200 -> 200x400
  assert.equal(photo.h, 400);

  const files = readdirSync(join(dataDir, 'photos'));
  assert.deepEqual(files.sort(), [`${photo.id}.jpg`, `${photo.id}_t.jpg`].sort());

  const full = Buffer.from(await (await fetch(`${BASE}/api/photos/${photo.id}/full`, { headers: { cookie: admin } })).arrayBuffer());
  const meta = await sharp(full).metadata();
  assert.equal(meta.exif, undefined, 'EXIF phải bị xoá');
  assert.equal(meta.xmp, undefined);
  assert.equal(meta.orientation, undefined);
  assert.ok(!full.includes('SECRET-OWNER'));
});

test('từ chối file giả dạng ảnh', async () => {
  for (const [buf, name] of [
    [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'x.jpg'],
    [Buffer.from('<?php system($_GET[1]); ?>'.padEnd(64, ' ')), 'x.png'],
    [Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]), 'broken.jpg'],
  ]) {
    const fd = new FormData();
    fd.append('photo', new Blob([buf], { type: 'image/jpeg' }), name);
    const r = await fetch(`${BASE}/api/photos`, { method: 'POST', headers: { cookie: admin, 'X-Requested-With': 'xmas' }, body: fd });
    assert.ok([415, 422].includes(r.status), `${name} => ${r.status}`);
  }
});

test('đường dẫn ảnh không hợp lệ => 404', async () => {
  for (const p of ['../photos.json/full', 'abc/full', `${'a'.repeat(32)}/full`, `${'a'.repeat(32)}/../../x`]) {
    const r = await fetch(`${BASE}/api/photos/${p}`, { headers: { cookie: admin } });
    assert.equal(r.status, 404, p);
  }
});

test('sửa lời nhắn & xoá ảnh', async () => {
  const list = await (await fetch(`${BASE}/api/photos`, { headers: { cookie: admin } })).json();
  const id = list.photos[0].id;
  const u = await fetch(`${BASE}/api/photos/${id}`, { method: 'PATCH', headers: { ...H, cookie: admin }, body: JSON.stringify({ message: 'Mới' }) });
  assert.equal((await u.json()).photo.message, 'Mới');
  const d = await fetch(`${BASE}/api/photos/${id}`, { method: 'DELETE', headers: { ...H, cookie: admin } });
  assert.equal(d.status, 204);
  assert.deepEqual(readdirSync(join(dataDir, 'photos')), []);
  assert.deepEqual(JSON.parse(readFileSync(join(dataDir, 'photos.json'), 'utf8')), []);
});

test('giới hạn số lần đăng nhập sai', async () => {
  const statuses = [];
  for (let i = 0; i < 7; i++) statuses.push((await login('wrong-code-' + i)).status);
  assert.deepEqual(statuses.slice(0, 5), [401, 401, 401, 401, 401]);
  assert.equal(statuses[5], 429);
  // đúng mã cũng bị khoá trong thời gian phạt
  assert.equal((await login('view-123456')).status, 429);
});
