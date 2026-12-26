import express from 'express';
import { Fee } from '../models/Fee.js';
import { Case } from '../models/Case.js';
import { Client } from '../models/Client.js';
import { Office } from '../models/Office.js';
import { MessageLog } from '../models/MessageLog.js';
import { requireAuth } from '../middleware/auth.js';
import { providerFor } from '../services/whatsapp/index.js';
import { formatArabicDate } from '../services/extract.js';
import { objectIdParam } from '../middleware/validate.js';

export const feesRouter = express.Router();
feesRouter.use(requireAuth);

feesRouter.get('/', async (req, res) => {
  const fees = await Fee.find({ officeId: req.user.officeId })
    .populate('clientId', 'name phone')
    .populate('caseId', 'caseNumber title')
    .sort({ dueDate: 1 })
    .lean();
  const today = new Date();
  res.json(fees.map((f) => ({
    ...f,
    state: f.status === 'paid' ? 'paid' : (new Date(f.dueDate) < today ? 'overdue' : 'due'),
  })));
});

feesRouter.post('/', async (req, res) => {
  const { caseId, amount, dueDate } = req.body || {};
  if (!caseId || !amount || !dueDate) return res.status(400).json({ error: 'القضية والمبلغ وتاريخ الاستحقاق مطلوبين' });
  const caseDoc = await Case.findOne({ _id: caseId, officeId: req.user.officeId });
  if (!caseDoc) return res.status(404).json({ error: 'القضية غير موجودة' });
  const fee = await Fee.create({
    officeId: req.user.officeId,
    caseId: caseDoc._id,
    clientId: caseDoc.clientId,
    amount: Number(amount),
    dueDate: new Date(dueDate),
  });
  res.status(201).json(fee);
});

feesRouter.post('/:id/remind', objectIdParam('id'), async (req, res) => {
  const fee = await Fee.findOne({ _id: req.params.id, officeId: req.user.officeId });
  if (!fee) return res.status(404).json({ error: 'الأتعاب غير موجودة' });
  const office = await Office.findById(req.user.officeId);
  const client = await Client.findOne({ _id: fee.clientId, officeId: office._id });
  const caseDoc = await Case.findOne({ _id: fee.caseId, officeId: office._id });
  if (!client?.phone) return res.status(400).json({ error: 'الموكل مالوش رقم واتساب' });

  const body = `أستاذ/ة ${client.name}، تذكير ودّي من ${office.name} بخصوص أتعاب القضية ${caseDoc?.caseNumber || ''} بمبلغ ${fee.amount} جنيه، والمستحقة ${formatArabicDate(fee.dueDate)}. شكرًا لتعاونكم.`;
  let send;
  try {
    send = await providerFor(office).sendTemplate({
      to: client.phone,
      templateName: 'fee_reminder',
      params: [client.name, `${fee.amount}`, formatArabicDate(fee.dueDate)],
      body,
    });
  } catch (err) {
    return res.status(502).json({ error: `فشل إرسال التذكير: ${err.message}` });
  }

  await MessageLog.create({
    officeId: office._id, clientId: client._id, caseId: fee.caseId, direction: 'out',
    to: client.phone, body, templateName: 'fee_reminder', provider: send.provider,
    status: send.status, providerMessageId: send.providerMessageId,
  });
  fee.remindersSent += 1;
  fee.lastReminderAt = new Date();
  await fee.save();
  res.json({ fee, send });
});

feesRouter.post('/:id/paid', objectIdParam('id'), async (req, res) => {
  const fee = await Fee.findOneAndUpdate(
    { _id: req.params.id, officeId: req.user.officeId },
    { $set: { status: 'paid', paidAt: new Date() } },
    { new: true }
  );
  if (!fee) return res.status(404).json({ error: 'الأتعاب غير موجودة' });
  res.json(fee);
});
