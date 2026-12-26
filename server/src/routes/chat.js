import express from 'express';
import { MessageLog } from '../models/MessageLog.js';
import { Client } from '../models/Client.js';
import { Office } from '../models/Office.js';
import { requireAuth } from '../middleware/auth.js';
import { providerFor } from '../services/whatsapp/index.js';
import { answerClientQuestion } from '../services/clientAgent.js';
import { objectIdParam } from '../middleware/validate.js';

export const chatRouter = express.Router();
chatRouter.use(requireAuth);

// كل محادثات الموكلين مع آخر رسالة في كل واحدة
chatRouter.get('/', async (req, res) => {
  const logs = await MessageLog.find({ officeId: req.user.officeId }).sort({ createdAt: -1 }).limit(500).lean();
  const byClient = new Map();
  for (const m of logs) {
    const key = String(m.clientId || 'unknown');
    if (!byClient.has(key)) byClient.set(key, { clientId: m.clientId, last: m, unread: 0, count: 0 });
    const t = byClient.get(key);
    t.count += 1;
    if (m.direction === 'in') t.unread += 1;
  }
  const ids = [...byClient.values()].map((v) => v.clientId).filter(Boolean);
  const clients = await Client.find({ _id: { $in: ids }, officeId: req.user.officeId }).lean();
  const map = new Map(clients.map((c) => [String(c._id), c]));
  const threads = [...byClient.values()]
    .filter((v) => v.clientId)
    .map((v) => ({
      clientId: v.clientId,
      client: map.get(String(v.clientId)) || null,
      lastMessage: v.last.body,
      lastDirection: v.last.direction,
      lastAt: v.last.createdAt,
      count: v.count,
    }));
  res.json(threads);
});

chatRouter.get('/:clientId', objectIdParam('clientId'), async (req, res) => {
  const client = await Client.findOne({ _id: req.params.clientId, officeId: req.user.officeId });
  if (!client) return res.status(404).json({ error: 'الموكل غير موجود' });
  const messages = await MessageLog.find({ officeId: req.user.officeId, clientId: client._id }).sort({ createdAt: 1 }).limit(200).lean();
  res.json({ client, messages });
});

chatRouter.post('/:clientId', objectIdParam('clientId'), async (req, res) => {
  const { body, auto } = req.body || {};
  const office = await Office.findById(req.user.officeId);
  const client = await Client.findOne({ _id: req.params.clientId, officeId: office._id });
  if (!client) return res.status(404).json({ error: 'الموكل غير موجود' });

  let text = body;
  if (auto) {
    const answer = await answerClientQuestion({ office, client, text: body || 'الجلسة القادمة امتى؟' });
    text = answer.reply;
  }
  if (!text || !String(text).trim()) return res.status(400).json({ error: 'الرسالة فاضية' });

  const send = await providerFor(office).sendText({ to: client.phone, body: text });
  const log = await MessageLog.create({
    officeId: office._id, clientId: client._id, direction: 'out', to: client.phone,
    body: text, provider: send.provider, status: send.status, providerMessageId: send.providerMessageId,
  });
  req.app.get('io')?.to(`office:${office._id}`).emit('chat:message', { clientId: client._id, body: text, direction: 'out' });
  res.status(201).json(log);
});
