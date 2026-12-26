// تحقق بسيط من المدخلات — بيمنع تمرير كائنات بدل قيم (NoSQL injection) ومنع الـ CastError
import mongoose from 'mongoose';

export const isObjectId = (v) => typeof v === 'string' && mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(v);

export const asString = (v, max = 2000) => {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, max);
};

export const asEnum = (v, allowed, fallback = null) =>
  typeof v === 'string' && allowed.includes(v) ? v : fallback;

export function objectIdParam(paramName = 'id') {
  return (req, res, next) => {
    if (!isObjectId(req.params[paramName])) return res.status(400).json({ error: 'معرّف غير صالح' });
    return next();
  };
}
