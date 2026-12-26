import express from 'express';
import mongoose from 'mongoose';
import { Media } from '../models/Media.js';
import { requireAuth } from '../middleware/auth.js';
import { isObjectId } from '../middleware/validate.js';

export const mediaRouter = express.Router();

mediaRouter.post('/', requireAuth, async (req, res) => {
  const { filename, mimeType, dataBase64 } = req.body || {};
  if (!dataBase64) return res.status(400).json({ error: 'الملف مطلوب' });
  const buf = Buffer.from(String(dataBase64), 'base64');
  if (buf.length > 4 * 1024 * 1024) return res.status(413).json({ error: 'الحد الأقصى ٤ ميجا' });
  const media = await Media.create({
    officeId: req.user.officeId,
    filename: filename || 'decision',
    mimeType: mimeType || 'application/octet-stream',
    size: buf.length,
    data: buf,
  });
  res.status(201).json({ id: media._id, url: `/api/media/${media._id}`, size: buf.length });
});

mediaRouter.get('/:id', requireAuth, async (req, res) => {
  if (!isObjectId(req.params.id)) return res.status(400).json({ error: 'معرّف غير صالح' });
  const media = await Media.findOne({ _id: req.params.id, officeId: req.user.officeId });
  if (!media) return res.status(404).end();
  res.set('Content-Type', media.mimeType || 'application/octet-stream');
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(media.data);
});
