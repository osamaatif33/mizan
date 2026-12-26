import express from 'express';
import mongoose from 'mongoose';
import { Client } from '../models/Client.js';
import { Case } from '../models/Case.js';
import { requireAuth } from '../middleware/auth.js';
import { objectIdParam } from '../middleware/validate.js';

export const clientsRouter = express.Router();
clientsRouter.use(requireAuth);

clientsRouter.get('/', async (req, res) => {
  const clients = await Client.find({ officeId: req.user.officeId }).sort({ createdAt: -1 }).lean();
  const counts = await Case.aggregate([
    { $match: { officeId: new mongoose.Types.ObjectId(req.user.officeId) } },
    { $group: { _id: '$clientId', n: { $sum: 1 } } },
  ]);
  const map = new Map(counts.map((c) => [String(c._id), c.n]));
  res.json(clients.map((c) => ({ ...c, caseCount: map.get(String(c._id)) || 0 })));
});

clientsRouter.post('/', async (req, res) => {
  const { name, phone, notes } = req.body || {};
  if (!name || !phone) return res.status(400).json({ error: 'الاسم ورقم الواتساب مطلوبين' });
  const client = await Client.create({ officeId: req.user.officeId, name, phone: normalizePhone(phone), notes });
  res.status(201).json(client);
});

clientsRouter.patch('/:id', objectIdParam('id'), async (req, res) => {
  const client = await Client.findOneAndUpdate(
    { _id: req.params.id, officeId: req.user.officeId },
    { $set: pick(req.body, ['name', 'phone', 'notes']) },
    { new: true }
  );
  if (!client) return res.status(404).json({ error: 'الموكل غير موجود' });
  res.json(client);
});

function pick(obj = {}, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

export function normalizePhone(phone) {
  let p = String(phone).replace(/[^\d+]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  if (p.startsWith('00')) p = p.slice(2);
  if (p.startsWith('0')) p = `20${p.slice(1)}`; // Egypt local -> E.164 without +
  return p;
}
