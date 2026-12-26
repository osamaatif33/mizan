import express from 'express';
import { DecisionDraft } from '../models/DecisionDraft.js';
import { Case } from '../models/Case.js';
import { Client } from '../models/Client.js';
import { Hearing } from '../models/Hearing.js';
import { MessageLog } from '../models/MessageLog.js';
import { Office } from '../models/Office.js';
import { Media } from '../models/Media.js';
import { requireAuth } from '../middleware/auth.js';
import { createDraftFromText } from '../services/intake.js';
import { transcribeAudio, transcriberStatus } from '../services/transcribe.js';
import { isObjectId, objectIdParam, asString } from '../middleware/validate.js';
import { sniffFile, MAX_AUDIO_BYTES, MAX_IMAGE_BYTES } from '../services/fileGuard.js';
import { providerFor } from '../services/whatsapp/index.js';
import { buildClientMessage, formatArabicDate } from '../services/extract.js';

export const draftsRouter = express.Router();
draftsRouter.use(requireAuth);

draftsRouter.get('/', async (req, res) => {
  const filter = { officeId: req.user.officeId };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.caseId) filter.caseId = req.query.caseId;
  const drafts = await DecisionDraft.find(filter)
    .populate('caseId', 'caseNumber title court')
    .populate('clientId', 'name phone')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json(drafts);
});

// Manual / simulated intake (also the path used by the WhatsApp webhook).
draftsRouter.post('/intake', async (req, res) => {
  const { caseId, text, sourceType } = req.body || {};
  if (!text || !String(text).trim()) return res.status(400).json({ error: 'النص مطلوب' });
  const office = await Office.findById(req.user.officeId);
  const caseDoc = caseId ? await Case.findOne({ _id: caseId, officeId: office._id }) : null;
  const payload = await createDraftFromText({
    office,
    caseDoc,
    text: String(text),
    sourceType: sourceType || 'text',
    createdBy: req.user.id,
    io: req.app.get('io'),
  });
  res.status(payload.unmatched ? 200 : 201).json(payload);
});

// حالة التفريغ: الواجهة بتعرف منه إذا كان التسجيل هيتفرّغ فعلاً ولا محتاج مفتاح
draftsRouter.get('/transcriber', (req, res) => res.json(transcriberStatus()));

// تسجيل صوت من المتصفح: بنستقبل الصوت خام (audio/*) وبنفرّغه وبنعمل مسودة على طول
draftsRouter.post(
  '/audio',
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '25mb' }),
  async (req, res) => {
    const buffer = Buffer.isBuffer(req.body) ? req.body : null;
    if (!buffer || !buffer.length) return res.status(400).json({ error: 'مفيش صوت وصل' });
    if (buffer.length > MAX_AUDIO_BYTES) return res.status(413).json({ error: 'التسجيل أكبر من ١٥ ميجا — سجّل مدة أقصر' });
    const sniff = sniffFile(buffer);
    if (sniff.kind !== 'audio') return res.status(415).json({ error: 'الملف مش تسجيل صوتي معروف (webm / ogg / mp4 / wav / mp3)' });

    const office = await Office.findById(req.user.officeId);
    const caseId = req.query.caseId || req.body?.caseId;
    const caseDoc = caseId ? await Case.findOne({ _id: caseId, officeId: office._id }) : null;
    const mimeType = sniff.type;

    const media = await Media.create({
      officeId: office._id,
      filename: `recording-${Date.now()}.webm`,
      mimeType,
      size: buffer.length,
      data: buffer,
    });

    const tr = await transcribeAudio({ buffer, mimeType });
    if (!tr.ok) {
      return res.status(200).json({
        ok: false,
        reason: tr.reason,
        needsKey: tr.reason === 'no-key',
        message:
          tr.reason === 'no-key'
            ? 'التسجيل اترفع، بس التفريغ الصوتي مش مفعّل على السيرفر. محتاج مفتاح OpenAI — أول ما يتحط في الإعدادات هيتفرّغ تلقائيًا.'
            : tr.reason === 'empty-transcript'
            ? 'التسجيل وصل بس مفيش كلام واضح فيه — جرّب تسجل تاني.'
            : `التفريغ فشل (${tr.message || tr.reason}). جرّب تاني أو اكتب النص يدويًا.`,
        mediaUrl: `/api/media/${media._id}`,
      });
    }

    const payload = await createDraftFromText({
      office,
      caseDoc,
      text: tr.text,
      transcript: tr.text,
      sourceType: 'voice',
      mediaUrl: `/api/media/${media._id}`,
      createdBy: req.user.id,
      io: req.app.get('io'),
    });

    res.status(payload.unmatched ? 200 : 201).json({ ok: true, transcript: tr.text, mediaUrl: `/api/media/${media._id}`, ...payload });
  },
);

// رفع قرار الجلسة (صورة أو فويس نوت) مع نص اختياري (تفريغ)
draftsRouter.post('/upload', async (req, res) => {
  const { caseId, sourceType, filename, mimeType, dataBase64, text } = req.body || {};
  if (!dataBase64) return res.status(400).json({ error: 'الملف مطلوب' });
  const buf = Buffer.from(String(dataBase64), 'base64');
  if (!buf.length) return res.status(400).json({ error: 'الملف فاضي' });
  const sniff = sniffFile(buf);
  if (sniff.kind === 'unknown') return res.status(415).json({ error: 'نوع الملف مش مسموح — صور (PNG/JPG/WEBP) أو تسجيل صوتي بس' });
  const cap = sniff.kind === 'image' ? MAX_IMAGE_BYTES : MAX_AUDIO_BYTES;
  if (buf.length > cap) return res.status(413).json({ error: `الحد الأقصى ${Math.round(cap / (1024 * 1024))} ميجا` });
  const office = await Office.findById(req.user.officeId);
  const media = await Media.create({
    officeId: office._id, filename: asString(filename, 120) || 'decision', mimeType: sniff.type, size: buf.length, data: buf,
  });
  const caseDoc = caseId ? await Case.findOne({ _id: caseId, officeId: office._id }) : null;
  const payload = await createDraftFromText({
    office, caseDoc, text: String(text || '').trim(),
    sourceType: sourceType === 'voice' ? 'voice' : 'image',
    mediaUrl: `/api/media/${media._id}`,
    createdBy: req.user.id, io: req.app.get('io'),
  });
  res.status(payload.unmatched ? 200 : 201).json(payload);
});

draftsRouter.post('/:id/approve', objectIdParam('id'), async (req, res) => {
  const draft = await DecisionDraft.findOne({ _id: req.params.id, officeId: req.user.officeId });
  if (!draft) return res.status(404).json({ error: 'المسودة غير موجودة' });
  if (draft.status === 'sent') return res.status(409).json({ error: 'اتبعتت بالفعل' });

  const office = await Office.findById(req.user.officeId);
  const caseDoc = draft.caseId ? await Case.findOne({ _id: draft.caseId, officeId: office._id }) : null;
  const client = draft.clientId ? await Client.findOne({ _id: draft.clientId, officeId: office._id }) : null;

  const body = (req.body || {});
  const result = body.result ?? draft.extracted?.result;
  const decisionType = body.decisionType ?? draft.extracted?.decisionType;
  const nextDate = body.nextDate ? new Date(body.nextDate) : draft.extracted?.nextDate;

  // 1) Record the hearing outcome + move the case's next date
  let hearing = null;
  if (caseDoc) {
    hearing = await Hearing.create({
      officeId: office._id,
      caseId: caseDoc._id,
      date: new Date(),
      court: body.court || draft.extracted?.court || caseDoc.court,
      result,
      nextDate: nextDate || undefined,
      decisionText: draft.rawText,
      source: draft.sourceType,
    });
    if (nextDate) await Case.updateOne({ _id: caseDoc._id }, { $set: { nextHearingAt: nextDate } });
  }

  // 2) Build the exact text the client receives, then send it through the office provider
  const clientMessage = body.clientMessage || draft.clientMessage || buildClientMessage({
    clientName: client?.name,
    caseNumber: draft.extracted?.caseNumber || caseDoc?.caseNumber,
    decisionType,
    result,
    nextDate,
    officeName: office.name,
  });

  let send = { status: 'skipped', providerMessageId: null, provider: 'none' };
  if (client?.phone) {
    try {
      const provider = providerFor(office);
      send = await provider.sendTemplate({
        to: client.phone,
        templateName: 'hearing_update',
        params: [client?.name || 'الموكل', `${decisionType || ''}${nextDate ? ' - ' + formatArabicDate(nextDate) : ''}`.trim()],
        body: clientMessage,
      });
      await MessageLog.create({
        officeId: office._id,
        clientId: client._id,
        caseId: caseDoc?._id,
        direction: 'out',
        to: client.phone,
        body: clientMessage,
        templateName: 'hearing_update',
        provider: send.provider,
        status: send.status,
        providerMessageId: send.providerMessageId,
      });
    } catch (err) {
      send = { status: 'failed', error: err.message, provider: 'cloud' };
    }
  }

  draft.status = send.status === 'failed' ? 'approved' : 'sent';
  draft.extracted = { ...(draft.extracted?.toObject?.() || draft.extracted || {}), result, decisionType, nextDate: nextDate || null };
  draft.clientMessage = clientMessage;
  draft.hearingId = hearing?._id;
  draft.approvedBy = req.user.id;
  draft.approvedAt = new Date();
  if (send.status !== 'failed') draft.sentAt = new Date();
  await draft.save();

  const io = req.app.get('io');
  io?.to(`office:${office._id}`).emit('draft:updated', { draftId: draft._id, status: draft.status });
  io?.to(`office:${office._id}`).emit('toast', {
    kind: send.status === 'failed' ? 'error' : 'success',
    text: send.status === 'failed' ? `فشل الإرسال: ${send.error}` : 'تم إرسال التحديث للموكل',
  });

  res.json({ draft, send, hearing });
});

draftsRouter.post('/:id/reject', async (req, res) => {
  const draft = await DecisionDraft.findOneAndUpdate(
    { _id: req.params.id, officeId: req.user.officeId },
    { $set: { status: 'rejected' } },
    { new: true }
  );
  if (!draft) return res.status(404).json({ error: 'المسودة غير موجودة' });
  res.json(draft);
});
