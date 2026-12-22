// Đọc và kiểm tra cấu hình từ biến môi trường. Thiếu hoặc yếu thì dừng hẳn.
import { createHash } from 'node:crypto';

function req(name, minLen = 1) {
  const v = process.env[name];
  if (!v || v.trim().length < minLen) {
    throw new Error(`Thiếu hoặc quá ngắn biến môi trường ${name} (tối thiểu ${minLen} ký tự)`);
  }
  return v.trim();
}

function int(name, def, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return def;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${name} phải trong [${min}, ${max}]`);
  return n;
}

export function loadConfig() {
  const viewCode = req('VIEW_CODE', 6);
  const adminCode = req('ADMIN_CODE', 10);
  if (viewCode === adminCode) throw new Error('VIEW_CODE và ADMIN_CODE phải khác nhau');
  const sessionSecret = req('SESSION_SECRET', 32);

  const cfg = {
    port: int('PORT', 3000, 1, 65535),
    dataDir: process.env.DATA_DIR || '/data',
    distDir: process.env.DIST_DIR || new URL('../dist', import.meta.url).pathname,
    viewCode,
    adminCode,
    sessionSecret,
    // Đổi mã => phiên cũ của vai trò đó mất hiệu lực
    viewFingerprint: createHash('sha256').update('v:' + viewCode).digest('hex').slice(0, 12),
    adminFingerprint: createHash('sha256').update('a:' + adminCode).digest('hex').slice(0, 12),
    recipientName: (process.env.RECIPIENT_NAME || 'em').slice(0, 60),
    senderName: (process.env.SENDER_NAME || '').slice(0, 60),
    wishMessage: (process.env.WISH_MESSAGE || 'Giáng Sinh an lành và hạnh phúc!').replace(/\\n/g, '\n').slice(0, 2000),
    maxPhotos: int('MAX_PHOTOS', 150, 1, 1000),
    maxUploadMB: int('MAX_UPLOAD_MB', 20, 1, 50),
    cookieSecure: process.env.COOKIE_SECURE !== 'false',
    trustProxy: int('TRUST_PROXY', 1, 0, 5),
    publicOrigin: process.env.PUBLIC_ORIGIN || '', // vd https://example.com; rỗng = so với Host
  };
  return Object.freeze(cfg);
}
