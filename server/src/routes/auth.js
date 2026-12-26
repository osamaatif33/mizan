import express from 'express';
import bcrypt from 'bcryptjs';
import { Office } from '../models/Office.js';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { requireAuth, createSession, clearSessionCookies, revokeSession, invalidateSessionCache, CSRF_COOKIE } from '../middleware/auth.js';
import { loginLimiter, registerLimiter } from '../middleware/security.js';
import { signToken } from '../middleware/auth.js';

export const authRouter = express.Router();

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

function publicUser(user) {
  return { id: user._id, name: user.name, email: user.email, role: user.role, officeId: user.officeId };
}
function publicOffice(office) {
  return {
    id: office._id, name: office.name, city: office.city, phone: office.phone,
    whatsapp: { provider: office.whatsapp?.provider || 'mock', displayNumber: office.whatsapp?.displayNumber || '' },
  };
}


// منطق الدخول المشترك (كوكي للويب / توكن للسكربتات)
async function authenticate(email, password) {
  const user = await User.findOne({ email: String(email || '').toLowerCase().trim() });
  if (!user || !user.active) return { status: 401, body: { error: 'بيانات الدخول غير صحيحة' } };

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { status: 423, body: { error: `الحساب مقفول مؤقتًا بعد محاولات دخول غلط. جرّب تاني بعد ${mins} دقيقة.`, lockedForMinutes: mins } };
  }

  const ok = await bcrypt.compare(String(password || ''), user.passwordHash);
  if (!ok) {
    const failed = (user.failedLogins || 0) + 1;
    const update = { failedLogins: failed };
    if (failed >= MAX_FAILED) update.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
    await User.updateOne({ _id: user._id }, { $set: update });
    if (failed >= MAX_FAILED) return { status: 423, body: { error: `الحساب اتقفل ${LOCK_MINUTES} دقيقة بعد ${MAX_FAILED} محاولات غلط.`, lockedForMinutes: LOCK_MINUTES } };
    return { status: 401, body: { error: `بيانات الدخول غير صحيحة (${MAX_FAILED - failed} محاولة متبقية قبل قفل الحساب)` } };
  }

  await User.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  return { status: 200, user };
}

authRouter.post('/register', registerLimiter, async (req, res) => {
  const { officeName, name, email, password, phone, city } = req.body || {};
  if (!officeName || !name || !email || !password) {
    return res.status(400).json({ error: 'كل الحقول المطلوبة لازم تتكتب' });
  }
  if (String(password).length < 8) return res.status(400).json({ error: 'كلمة السر ٨ حروف على الأقل' });

  const exists = await User.findOne({ email: String(email).toLowerCase() });
  if (exists) return res.status(409).json({ error: 'الإيميل مسجّل بالفعل' });

  const office = await Office.create({ name: officeName, city, phone });
  const passwordHash = await bcrypt.hash(String(password), 12);
  const user = await User.create({ officeId: office._id, name, email, passwordHash, role: 'owner', phone });

  const { csrf } = await createSession({ user, req, res });
  res.status(201).json({ user: publicUser(user), office: publicOffice(office), csrf });
});

authRouter.post('/login', loginLimiter, async (req, res) => {
  const out = await authenticate(req.body?.email, req.body?.password);
  if (!out.user) return res.status(out.status).json(out.body);
  const office = await Office.findById(out.user.officeId);
  const { csrf } = await createSession({ user: out.user, req, res });
  res.json({ user: publicUser(out.user), office: publicOffice(office), csrf });
});

// دخول برمجي للسكربتات/التكامل: بيرجّع توكن Bearer بدل كوكي (بدون CSRF لأنه مش متعرض للـCSRF)
authRouter.post('/token', loginLimiter, async (req, res) => {
  const out = await authenticate(req.body?.email, req.body?.password);
  if (!out.user) return res.status(out.status).json(out.body);
  const office = await Office.findById(out.user.officeId);
  res.json({ token: signToken(out.user), user: publicUser(out.user), office: publicOffice(office) });
});

authRouter.post('/logout', async (req, res) => {
  try {
    const cookies = req.headers.cookie || '';
    const match = /mizan_session=([^;]+)/.exec(cookies);
    if (match) {
      const jwt = await import('jsonwebtoken');
      const payload = jwt.default.decode(decodeURIComponent(match[1]));
      if (payload?.jti) {
        await revokeSession(payload.jti);
        invalidateSessionCache(payload.jti);
      }
    }
  } catch (err) {
    console.error('[auth] logout revoke failed');
  }
  clearSessionCookies(res);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ error: 'الجلسة انتهت' });
  const office = await Office.findById(user.officeId);
  res.json({ user: publicUser(user), office: publicOffice(office), csrf: (req.headers.cookie || '').match(/mizan_csrf=([^;]+)/)?.[1] || null });
});

authRouter.get('/sessions', requireAuth, async (req, res) => {
  const list = await Session.find({ userId: req.user.id, revokedAt: null, expiresAt: { $gt: new Date() } })
    .select('createdAt userAgent ip')
    .sort({ createdAt: -1 })
    .lean();
  res.json({ count: list.length, sessions: list });
});

authRouter.post('/sessions/revoke-all', requireAuth, async (req, res) => {
  const r = await Session.updateMany({ userId: req.user.id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  clearSessionCookies(res);
  res.json({ ok: true, revoked: r.modifiedCount });
});
