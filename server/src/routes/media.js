import express from 'express';
import mongoose from 'mongoose';
import { Media } from '../models/Media.js';
import { requireAuth } from '../middleware/auth.js';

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

mediaRouter.get('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).end();
  const media = await Media.findById(req.params.id);
  if (!media) return res.status(404).end();
  res.set('Content-Type', media.mimeType || 'application/octet-stream');
  res.set('Cache-Control', 'private, max-age=3600');
  res.send(media.data);
});
