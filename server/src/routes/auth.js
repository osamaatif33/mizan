import express from 'express';
import bcrypt from 'bcryptjs';
import { Office } from '../models/Office.js';
import { User } from '../models/User.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { loginLimiter, registerLimiter } from '../middleware/security.js';

export const authRouter = express.Router();

authRouter.post('/register', registerLimiter, async (req, res) => {
  const { officeName, name, email, password, phone, city } = req.body || {};
  if (!officeName || !name || !email || !password) {
    return res.status(400).json({ error: 'كل الحقول المطلوبة لازم تتكتب' });
  }
  if (String(password).length < 6) return res.status(400).json({ error: 'كلمة السر ٦ حروف على الأقل' });

  const exists = await User.findOne({ email: String(email).toLowerCase() });
  if (exists) return res.status(409).json({ error: 'الإيميل مسجّل بالفعل' });

  const office = await Office.create({ name: officeName, city, phone });
  const passwordHash = await bcrypt.hash(String(password), 10);
  const user = await User.create({ officeId: office._id, name, email, passwordHash, role: 'owner', phone });

  res.status(201).json({ token: signToken(user), user: publicUser(user), office: publicOffice(office) });
});

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  const user = await User.findOne({ email: String(email || '').toLowerCase() });
  if (!user || !user.active) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  const ok = await bcrypt.compare(String(password || ''), user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  const office = await Office.findById(user.officeId);
  res.json({ token: signToken(user), user: publicUser(user), office: publicOffice(office) });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  const office = await Office.findById(req.user.officeId);
  res.json({ user: publicUser(user), office: publicOffice(office) });
});

export function publicUser(u) {
  if (!u) return null;
  return { id: u._id, name: u.name, email: u.email, role: u.role, phone: u.phone, officeId: u.officeId };
}

export function publicOffice(o) {
  if (!o) return null;
  return {
    id: o._id,
    name: o.name,
    city: o.city,
    phone: o.phone,
    plan: o.plan,
    whatsapp: {
      provider: o.whatsapp?.provider || 'mock',
      displayNumber: o.whatsapp?.displayNumber || null,
      phoneNumberId: o.whatsapp?.phoneNumberId || null,
      wabaId: o.whatsapp?.wabaId || null,
      connectedAt: o.whatsapp?.connectedAt || null,
    },
  };
}
