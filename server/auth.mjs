// Phiên đăng nhập dạng token ký HMAC trong cookie HttpOnly, cùng bộ giới hạn số lần thử.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const VIEW_TTL = 30 * 24 * 3600; // 30 ngày
const ADMIN_TTL = 12 * 3600; // 12 giờ

const b64 = (s) => Buffer.from(s).toString('base64url');

function safeEqualStr(a, b) {
  // Băm trước để độ dài bằng nhau, so sánh thời gian hằng
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

export function createAuth(cfg) {
  const cookieName = cfg.cookieSecure ? '__Host-xmas' : 'xmas';

  const sign = (payload) => createHmac('sha256', cfg.sessionSecret).update(payload).digest('base64url');
  const fp = (role) => (role === 'admin' ? cfg.adminFingerprint : cfg.viewFingerprint);

  function issue(res, role) {
    const ttl = role === 'admin' ? ADMIN_TTL : VIEW_TTL;
    const payload = b64(JSON.stringify({ r: role, e: Math.floor(Date.now() / 1000) + ttl, f: fp(role) }));
    const token = `${payload}.${sign(payload)}`;
    res.cookie(cookieName, token, {
      httpOnly: true,
      secure: cfg.cookieSecure,
      sameSite: 'strict',
      path: '/',
      maxAge: ttl * 1000,
    });
  }

  function clear(res) {
    res.clearCookie(cookieName, { httpOnly: true, secure: cfg.cookieSecure, sameSite: 'strict', path: '/' });
  }

  function readCookie(req) {
    const header = req.headers.cookie || '';
    for (const part of header.split(';')) {
      const i = part.indexOf('=');
      if (i < 0) continue;
      if (part.slice(0, i).trim() === cookieName) return part.slice(i + 1).trim();
    }
    return null;
  }

  function verify(req) {
    const token = readCookie(req);
    if (!token || token.length > 512) return null;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = sign(payload);
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (data.r !== 'admin' && data.r !== 'viewer') return null;
      if (typeof data.e !== 'number' || data.e < Date.now() / 1000) return null;
      if (data.f !== fp(data.r)) return null;
      return { role: data.r };
    } catch {
      return null;
    }
  }

  function checkCode(code) {
    if (typeof code !== 'string' || code.length === 0 || code.length > 200) return null;
    const c = code.trim();
    // Luôn so sánh cả hai mã để thời gian phản hồi không lộ thông tin
    const isAdmin = safeEqualStr(c, cfg.adminCode);
    const isView = safeEqualStr(c, cfg.viewCode);
    if (isAdmin) return 'admin';
    if (isView) return 'viewer';
    return null;
  }

  const requireViewer = (req, res, next) => {
    const s = verify(req);
    if (!s) return res.status(401).json({ error: 'unauthorized' });
    req.session = s;
    next();
  };
  const requireAdmin = (req, res, next) => {
    const s = verify(req);
    if (!s) return res.status(401).json({ error: 'unauthorized' });
    if (s.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
    req.session = s;
    next();
  };

  return { issue, clear, verify, checkCode, requireViewer, requireAdmin };
}

/**
 * Giới hạn đăng nhập sai: theo IP và toàn cục (chống dò mã phân tán).
 * Lưu trong bộ nhớ (một tiến trình), khởi động lại sẽ xoá bộ đếm.
 */
export function createLoginLimiter({ perIp = 5, windowMs = 15 * 60_000, globalMax = 60, globalWindowMs = 60 * 60_000 } = {}) {
  const ips = new Map(); // ip -> { count, resetAt }
  let global = { count: 0, resetAt: Date.now() + globalWindowMs };

  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of ips) if (v.resetAt <= now) ips.delete(k);
  }, 60_000).unref();

  function status(ip) {
    const now = Date.now();
    if (global.resetAt <= now) global = { count: 0, resetAt: now + globalWindowMs };
    if (global.count >= globalMax) return { blocked: true, retryAfter: Math.ceil((global.resetAt - now) / 1000) };
    const e = ips.get(ip);
    if (e && e.resetAt > now && e.count >= perIp) return { blocked: true, retryAfter: Math.ceil((e.resetAt - now) / 1000) };
    return { blocked: false, remaining: perIp - (e && e.resetAt > now ? e.count : 0) };
  }

  function fail(ip) {
    const now = Date.now();
    global.count++;
    const e = ips.get(ip);
    if (!e || e.resetAt <= now) ips.set(ip, { count: 1, resetAt: now + windowMs });
    else e.count++;
    if (ips.size > 50_000) ips.clear(); // chặn phình bộ nhớ
  }

  function succeed(ip) {
    ips.delete(ip);
  }

  return { status, fail, succeed };
}

/** Giới hạn tốc độ chung kiểu cửa sổ cố định. */
export function rateLimit({ max, windowMs, key = (req) => req.ip }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const now = Date.now();
    const k = key(req);
    let e = hits.get(k);
    if (!e || e.resetAt <= now) {
      e = { count: 0, resetAt: now + windowMs };
      hits.set(k, e);
    }
    if (++e.count > max) {
      res.set('Retry-After', String(Math.ceil((e.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'too_many_requests' });
    }
    if (hits.size > 50_000) hits.clear();
    next();
  };
}
