import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Session } from '../models/Session.js';

export const SESSION_COOKIE = 'mizan_session';
export const CSRF_COOKIE = 'mizan_csrf';

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k) out[k] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// على Render (HTTPS) الكوكي Secure؛ محليًا على http بنسيبها بدون Secure عشان الاختبارات
const isSecure = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);

const cookieOptions = (maxAgeMs) => ({
  httpOnly: true,
  secure: isSecure,
  sameSite: 'lax',
  path: '/',
  maxAge: maxAgeMs,
});

export function cookieFlags(maxAgeSeconds) {
  return `HttpOnly;${isSecure ? ' Secure;' : ''} SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}

// إنشاء جلسة + توكن قصير نسبيًا، وكوكيز HttpOnly + كوكي CSRF مقروء للـJS (double-submit)
export async function createSession({ user, req, res }) {
  const jti = crypto.randomUUID();
  const csrf = crypto.randomBytes(24).toString('hex');
  const days = 7;
  const expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000);

  await Session.create({
    jti,
    userId: user._id,
    officeId: user.officeId,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
    ip: String(req.ip || ''),
    expiresAt,
  });

  const token = jwt.sign(
    { sub: String(user._id), officeId: String(user.officeId), role: user.role, name: user.name, jti },
    config.jwtSecret,
    { expiresIn: `${days}d` }
  );

  res.cookie?.(SESSION_COOKIE, token, cookieOptions(days * 24 * 3600 * 1000));
  if (!res.cookie) {
    res.setHeader('Set-Cookie', [
      `${SESSION_COOKIE}=${token}; ${cookieFlags(days * 24 * 3600)}`,
      `${CSRF_COOKIE}=${csrf};${isSecure ? ' Secure;' : ''} SameSite=Lax; Path=/; Max-Age=${days * 24 * 3600}`,
    ]);
  } else {
    res.cookie(CSRF_COOKIE, csrf, { ...cookieOptions(days * 24 * 3600 * 1000), httpOnly: false });
  }
  return { token, csrf, jti };
}

export function clearSessionCookies(res) {
  const expired = 'Max-Age=0; Path=/';
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE}=; HttpOnly;${isSecure ? ' Secure;' : ''} SameSite=Lax; ${expired}`,
    `${CSRF_COOKIE}=;${isSecure ? ' Secure;' : ''} SameSite=Lax; ${expired}`,
  ]);
}

export async function revokeSession(jti) {
  if (!jti) return;
  await Session.updateOne({ jti }, { $set: { revokedAt: new Date() } });
}

const sessionCache = new Map(); // jti -> expiry ms (بيقلل قراءة الداتابيز في كل request)

async function sessionAlive(jti) {
  const cached = sessionCache.get(jti);
  if (cached && cached > Date.now()) return true;
  const s = await Session.findOne({ jti, revokedAt: null, expiresAt: { $gt: new Date() } }).select('_id').lean();
  if (s) sessionCache.set(jti, Date.now() + 15_000);
  return Boolean(s);
}

export function invalidateSessionCache(jti) {
  if (jti) sessionCache.delete(jti);
}

export async function requireAuth(req, res, next) {
  const cookies = parseCookies(req.headers.cookie);
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : null;
  const token = cookies[SESSION_COOKIE] || bearer;
  if (!token) return res.status(401).json({ error: 'مطلوب تسجيل الدخول' });

  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const viaCookie = Boolean(cookies[SESSION_COOKIE]);
    if (payload.jti && !(await sessionAlive(payload.jti))) {
      return res.status(401).json({ error: 'الجلسة انتهت، سجّل الدخول تاني' });
    }
    req.user = { id: payload.sub, officeId: payload.officeId, role: payload.role, name: payload.name, jti: payload.jti, viaCookie };
    if (viaCookie && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const csrfCookie = cookies[CSRF_COOKIE];
      const sent = req.headers['x-csrf-token'];
      if (!csrfCookie || !sent || String(sent) !== String(csrfCookie)) {
        return res.status(403).json({ error: 'طلب غير موثوق (CSRF) — أعد تحميل الصفحة وجرّب تاني' });
      }
    }
    return next();
  } catch {
    return res.status(401).json({ error: 'الجلسة انتهت، سجّل الدخول تاني' });
  }
}

// CSRF: أي طلب بيغيّر بيانات وجاي بكوكي لازم معاه هيدر مطابق لكوكي CSRF
export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (!req.user?.viaCookie) return next(); // Bearer token مش معرّض لـCSRF
  const cookies = parseCookies(req.headers.cookie);
  const sent = req.headers['x-csrf-token'];
  if (!cookies[CSRF_COOKIE] || !sent || String(sent) !== String(cookies[CSRF_COOKIE])) {
    return res.status(403).json({ error: 'طلب غير موثوق (CSRF) — أعد تحميل الصفحة وجرّب تاني' });
  }
  return next();
}

export function requireOwner(req, res, next) {
  if (req.user?.role !== 'owner') return res.status(403).json({ error: 'الصلاحية للمالك فقط' });
  return next();
}

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), officeId: String(user.officeId), role: user.role, name: user.name },
    config.jwtSecret,
    { expiresIn: config.jwtExpires }
  );
}
