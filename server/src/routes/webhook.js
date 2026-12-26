import express from 'express';
import { Office } from '../models/Office.js';
import { User } from '../models/User.js';
import { Client } from '../models/Client.js';
import { Case } from '../models/Case.js';
import { MessageLog } from '../models/MessageLog.js';
import { config } from '../config.js';
import { parseCloudWebhook } from '../services/whatsapp/index.js';
import { createDraftFromText } from '../services/intake.js';
import { answerClientQuestion } from '../services/clientAgent.js';
import { providerFor } from '../services/whatsapp/index.js';

export const webhookRouter = express.Router();

// Meta webhook verification handshake
webhookRouter.get('/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && token === config.whatsapp.verifyToken) return res.status(200).send(challenge);
  return res.sendStatus(403);
});

// Inbound messages from lawyers (voice note / photo of the hearing sheet / text)
webhookRouter.post('/whatsapp', async (req, res) => {
  res.sendStatus(200); // ack fast, Meta retries otherwise
  try {
    const messages = parseCloudWebhook(req.body);
    const io = req.app.get('io');
    for (const msg of messages) {
      let office = null;
      // المكتب بيتحدد من رقم الواتساب المستلم. مفيش fallback لمكتب تاني — الرسالة بتترفض بدل ما تتدخل مكتب غلط.
      if (msg.phoneNumberId) office = await Office.findOne({ 'whatsapp.phoneNumberId': msg.phoneNumberId });
      if (!office) {
        const clientOwner = await Client.findOne({ phone: msg.from }).select('officeId').lean();
        const lawyerOwner = clientOwner ? null : await User.findOne({ phone: { $in: [msg.from, `+${msg.from}`] } }).select('officeId').lean();
        const ownerId = clientOwner?.officeId || lawyerOwner?.officeId;
        if (ownerId) office = await Office.findById(ownerId);
      }
      if (!office) {
        console.warn('[webhook] dropped message: no office for number');
        continue;
      }

      const lawyer = await User.findOne({ officeId: office._id, phone: { $in: [msg.from, `+${msg.from}`] } });
      const client = await Client.findOne({ officeId: office._id, phone: msg.from });

      if (lawyer) {
        if (msg.type === 'audio' || msg.type === 'image') {
          // Media arrives but transcription/OCR need a configured provider (see README).
          await createDraftFromText({
            office,
            caseDoc: null,
            text: '',
            sourceType: msg.type === 'audio' ? 'voice' : 'image',
            mediaUrl: msg.mediaId,
            createdBy: lawyer._id,
            io,
          });
        } else if (msg.text) {
          await createDraftFromText({ office, caseDoc: null, text: msg.text, sourceType: 'text', createdBy: lawyer._id, io });
        }
      } else if (client) {
        await MessageLog.create({
          officeId: office._id, clientId: client._id, direction: 'in', to: msg.from,
          body: msg.text || `[${msg.type}]`, provider: 'cloud', status: 'received',
          providerMessageId: msg.providerMessageId,
        });
        io?.to(`office:${office._id}`).emit('client:message', { clientName: client.name, text: msg.text });

        // الوكيل بيرد من بيانات القضية، ولو السؤال حساس بيحوّله للمحامي
        if (msg.text) {
          const answer = await answerClientQuestion({ office, client, text: msg.text });
          try {
            const send = await providerFor(office).sendText({ to: client.phone, body: answer.reply });
            await MessageLog.create({
              officeId: office._id, clientId: client._id, direction: 'out', to: client.phone,
              body: answer.reply, provider: send.provider, status: send.status, providerMessageId: send.providerMessageId,
            });
            io?.to(`office:${office._id}`).emit('chat:message', { clientId: client._id, body: answer.reply, direction: 'out' });
          } catch (err) {
            console.error('[clientAgent] reply failed', err.message);
          }
          if (answer.escalate) {
            io?.to(`office:${office._id}`).emit('client:escalate', { clientName: client.name, text: msg.text, reason: answer.reason });
          }
        }
      }
    }
  } catch (err) {
    console.error('[webhook] failed', err.message);
  }
});
