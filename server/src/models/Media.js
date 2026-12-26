import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  filename: String,
  mimeType: String,
  size: Number,
  data: Buffer,
}, { timestamps: true });

mediaSchema.index({ officeId: 1, createdAt: -1 });

export const Media = mongoose.model('Media', mediaSchema);
