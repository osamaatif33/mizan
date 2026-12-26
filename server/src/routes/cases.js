import express from 'express';
import mongoose from 'mongoose';
import { Case } from '../models/Case.js';
import { Client } from '../models/Client.js';
import { Hearing } from '../models/Hearing.js';
import { DecisionDraft } from '../models/DecisionDraft.js';
import { Fee } from '../models/Fee.js';
import { MessageLog } from '../models/MessageLog.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizePhone } from './clients.js';
import { asEnum, asString, isObjectId, objectIdParam } from '../middleware/validate.js';

const escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const casesRouter = express.Router();
casesRouter.use(requireAuth);

casesRouter.get('/', async (req, res) => {
  const filter = { officeId: req.user.officeId };
  const status = asEnum(req.query.status, ['active', 'won', 'lost', 'closed']);
  if (status) filter.status = status;
  if (req.query.q) {
    filter.$or = [
      { title: new RegExp(escapeRegex(asString(req.query.q, 80)), 'i') },
      { caseNumber: new RegExp(escapeRegex(asString(req.query.q, 80)), 'i') },
    ];
  }
  const cases = await Case.find(filter).populate('clientId', 'name phone').sort({ nextHearingAt: 1, createdAt: -1 }).lean();
  const pending = await DecisionDraft.aggregate([
    { $match: { officeId: new mongoose.Types.ObjectId(req.user.officeId), status: 'pending' } },
    { $group: { _id: '$caseId', n: { $sum: 1 } } },
  ]);
  const pmap = new Map(pending.map((p) => [String(p._id), p.n]));
  res.json(cases.map((c) => ({ ...c, pendingDrafts: pmap.get(String(c._id)) || 0 })));
});

casesRouter.post('/', async (req, res) => {
  const { caseNumber, title, court, type, clientId, clientName, clientPhone, opposingParty, nextHearingAt, notes } = req.body || {};
  if (!caseNumber || !title) return res.status(400).json({ error: 'رقم القضية وعنوانها مطلوبين' });

  let client;
  if (clientId) {
    client = await Client.findOne({ _id: clientId, officeId: req.user.officeId });
  } else if (clientName && clientPhone) {
    client = await Client.create({ officeId: req.user.officeId, name: clientName, phone: normalizePhone(clientPhone) });
  }
  if (!client) return res.status(400).json({ error: 'لازم تختار موكل أو تضيف واحد جديد' });

  const doc = await Case.create({
    officeId: req.user.officeId,
    caseNumber: String(caseNumber).trim(),
    title,
    court,
    type,
    clientId: client._id,
    lawyerId: req.user.id,
    opposingParty,
    nextHearingAt: nextHearingAt ? new Date(nextHearingAt) : undefined,
    notes,
  });
  res.status(201).json(await doc.populate('clientId', 'name phone'));
});

casesRouter.get('/:id', objectIdParam('id'), async (req, res) => {
  const doc = await Case.findOne({ _id: req.params.id, officeId: req.user.officeId }).populate('clientId', 'name phone notes');
  if (!doc) return res.status(404).json({ error: 'القضية غير موجودة' });
  const [hearings, drafts, fees, messages] = await Promise.all([
    Hearing.find({ officeId: req.user.officeId, caseId: doc._id }).sort({ date: -1 }).lean(),
    DecisionDraft.find({ officeId: req.user.officeId, caseId: doc._id }).sort({ createdAt: -1 }).limit(20).lean(),
    Fee.find({ officeId: req.user.officeId, caseId: doc._id }).sort({ dueDate: 1 }).lean(),
    MessageLog.find({ officeId: req.user.officeId, caseId: doc._id }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);
  res.json({ case: doc, hearings, drafts, fees, messages });
});

casesRouter.patch('/:id', objectIdParam('id'), async (req, res) => {
  const allowed = ['title', 'court', 'type', 'status', 'opposingParty', 'notes', 'nextHearingAt'];
  const update = {};
  for (const k of allowed) if (req.body?.[k] !== undefined) update[k] = req.body[k];
  const doc = await Case.findOneAndUpdate({ _id: req.params.id, officeId: req.user.officeId }, { $set: update }, { new: true });
  if (!doc) return res.status(404).json({ error: 'القضية غير موجودة' });
  res.json(doc);
});

casesRouter.post('/:id/hearings', objectIdParam('id'), async (req, res) => {
  const { date, court, purpose } = req.body || {};
  if (!date) return res.status(400).json({ error: 'تاريخ الجلسة مطلوب' });
  const doc = await Case.findOne({ _id: req.params.id, officeId: req.user.officeId });
  if (!doc) return res.status(404).json({ error: 'القضية غير موجودة' });
  const hearing = await Hearing.create({ officeId: req.user.officeId, caseId: doc._id, date: new Date(date), court, purpose, source: 'manual' });
  await Case.updateOne({ _id: doc._id }, { $set: { nextHearingAt: new Date(date) } });
  res.status(201).json(hearing);
});
