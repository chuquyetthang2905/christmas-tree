import express from 'express';
import multer from 'multer';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadConfig } from './config.mjs';
import { createAuth, createLoginLimiter, rateLimit } from './auth.mjs';
import { processImage } from './images.mjs';
import { createStore, ID_RE } from './store.mjs';

const cfg = loadConfig();
const auth = createAuth(cfg);
const loginLimiter = createLoginLimiter();
const store = await createStore(cfg.dataDir);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', cfg.trustProxy);
app.set('etag', 'strong');

// ---------- Header bảo mật ----------
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com", // wasm-unsafe-eval: bắt buộc cho WebAssembly của MediaPipe
  "style-src 'self'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self' blob: data:", // blob:/data: cho texture nội bộ do three.js/GLTFLoader tạo
  "media-src 'self' blob:",
  'frame-src https://www.youtube-nocookie.com https://www.youtube.com', // trình phát YouTube nhúng cho nhạc nền
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "manifest-src 'self'",
  ...(cfg.cookieSecure ? ['upgrade-insecure-requests'] : []),
].join('; ');

app.use((req, res, next) => {
  res.set({
    'Content-Security-Policy': CSP,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  next();
});

app.get('/healthz', (_req, res) => res.type('text').send('ok'));

// ---------- API ----------
const api = express.Router();
api.use(rateLimit({ max: 600, windowMs: 60_000 }));
api.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Chống CSRF: cookie SameSite=Strict + header tuỳ biến + kiểm tra Origin
function sameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  if (req.get('x-requested-with') !== 'xmas') return res.status(403).json({ error: 'bad_request_origin' });
  const origin = req.get('origin');
  if (origin) {
    const expected = cfg.publicOrigin || `${req.protocol}://${req.get('host')}`;
    if (origin !== expected) return res.status(403).json({ error: 'bad_request_origin' });
  }
  next();
}
api.use(sameOrigin);
api.use(express.json({ limit: '4kb', strict: true }));

api.post('/login', async (req, res) => {
  const ip = req.ip || 'unknown';
  const st = loginLimiter.status(ip);
  if (st.blocked) {
    res.set('Retry-After', String(st.retryAfter));
    return res.status(429).json({ error: 'locked', retryAfter: st.retryAfter });
  }
  const role = auth.checkCode(req.body?.code);
  if (!role) {
    loginLimiter.fail(ip);
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 300));
    const after = loginLimiter.status(ip);
    return res.status(401).json({ error: 'wrong_code', remaining: after.blocked ? 0 : after.remaining, retryAfter: after.retryAfter });
  }
  loginLimiter.succeed(ip);
  auth.issue(res, role);
  res.json({ role });
});

api.post('/logout', (_req, res) => {
  auth.clear(res);
  res.json({ ok: true });
});

api.get('/me', auth.requireViewer, (req, res) => {
  res.json({
    role: req.session.role,
    name: cfg.recipientName,
    from: cfg.senderName,
    wish: cfg.wishMessage,
    maxPhotos: cfg.maxPhotos,
  });
});

api.get('/photos', auth.requireViewer, (_req, res) => res.json({ photos: store.list() }));

api.get('/photos/:id/:size', auth.requireViewer, (req, res) => {
  const { id, size } = req.params;
  if (!ID_RE.test(id) || (size !== 'full' && size !== 'thumb') || !store.get(id)) return res.status(404).end();
  res.set({ 'Cache-Control': 'private, max-age=604800, immutable', 'Content-Security-Policy': "default-src 'none'" });
  res.type('image/jpeg');
  res.sendFile(store.filePath(id, size), { dotfiles: 'deny', headers: { 'Cache-Control': 'private, max-age=604800, immutable' } }, (err) => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

// Upload: một file mỗi request, giữ trong RAM (đã giới hạn), không ghi file tạm
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: cfg.maxUploadMB * 1024 * 1024, files: 1, fields: 2, fieldSize: 2000, parts: 4, headerPairs: 50 },
});

// Giới hạn số ảnh xử lý đồng thời (HEIC tốn RAM)
let active = 0;
const waiters = [];
async function withSlot(fn) {
  if (active >= 2) {
    if (waiters.length >= 10) throw Object.assign(new Error('busy'), { status: 503 });
    await new Promise((r) => waiters.push(r));
  }
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiters.shift()?.();
  }
}

api.post(
  '/photos',
  auth.requireAdmin,
  rateLimit({ max: 120, windowMs: 60 * 60_000 }),
  (req, res, next) => {
    if (store.count() >= cfg.maxPhotos) return res.status(409).json({ error: 'too_many_photos' });
    next();
  },
  upload.single('photo'),
  async (req, res, next) => {
    try {
      if (!req.file?.buffer) return res.status(400).json({ error: 'no_file' });
      const out = await withSlot(() => processImage(req.file.buffer));
      req.file.buffer = null;
      const item = await store.add({ ...out, message: req.body?.message });
      res.status(201).json({ photo: { id: item.id, w: item.w, h: item.h, message: item.message, createdAt: item.createdAt } });
    } catch (e) {
      next(e);
    }
  },
);

api.patch('/photos/:id', auth.requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).end();
  const p = await store.update(req.params.id, { message: req.body?.message });
  if (!p) return res.status(404).json({ error: 'not_found' });
  res.json({ photo: { id: p.id, w: p.w, h: p.h, message: p.message, createdAt: p.createdAt } });
});

api.delete('/photos/:id', auth.requireAdmin, async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).end();
  const ok = await store.remove(req.params.id);
  res.status(ok ? 204 : 404).end();
});

api.use((_req, res) => res.status(404).json({ error: 'not_found' }));

app.use('/api', api);

// ---------- Tệp tĩnh (bản build Vite) ----------
const dist = cfg.distDir;
const indexHtml = join(dist, 'index.html');
if (!existsSync(indexHtml)) console.warn(`Chưa có ${indexHtml} — hãy chạy npm run build`);

app.get('/', (_req, res) => {
  res.set('Cache-Control', 'no-cache');
  res.sendFile(indexHtml);
});

app.use(
  express.static(dist, {
    index: false,
    dotfiles: 'ignore',
    redirect: false,
    fallthrough: true,
    setHeaders(res, path) {
      if (path.includes(`${join(dist, 'assets')}`)) res.set('Cache-Control', 'public, max-age=31536000, immutable');
      else res.set('Cache-Control', 'public, max-age=604800');
    },
  }),
);

app.use((_req, res) => res.status(404).type('text').send('Not found'));

// ---------- Xử lý lỗi: không lộ stack ----------
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  let status = err.status || 500;
  let code = err.message || 'error';
  if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    code = err.code.toLowerCase();
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'too_large';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'bad_json';
  } else if (status === 500 && /Input buffer|unsupported image|corrupt|heic|VipsJpeg|pngload|webpload/i.test(String(err.message))) {
    status = 422;
    code = 'invalid_image';
  }
  if (status >= 500 && code !== 'busy') console.error(err);
  if (!res.headersSent) res.status(status).json({ error: status >= 500 && code !== 'busy' ? 'server_error' : code });
});

const server = app.listen(cfg.port, () => console.log(`🎄 listening on :${cfg.port}`));
server.requestTimeout = 120_000;
server.headersTimeout = 30_000;
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
