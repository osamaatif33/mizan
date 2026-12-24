import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), officeId: String(user.officeId), role: user.role, name: user.name },
    config.jwtSecret,
    { expiresIn: config.jwtExpires }
  );
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'مطلوب تسجيل الدخول' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    req.user = { id: payload.sub, officeId: payload.officeId, role: payload.role, name: payload.name };
    return next();
  } catch {
    return res.status(401).json({ error: 'الجلسة انتهت، سجّل الدخول تاني' });
  }
}

export function requireOwner(req, res, next) {
  if (req.user?.role !== 'owner') return res.status(403).json({ error: 'الصلاحية للمالك فقط' });
  return next();
}
