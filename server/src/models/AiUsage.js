import mongoose from 'mongoose';

const aiUsageSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  requestId: { type: String, required: true, index: true },
  provider: { type: String, default: 'mock' },
  model: { type: String, default: 'mock' },
  intent: String,
  promptTokens: { type: Number, default: 0 },
  completionTokens: { type: Number, default: 0 },
  costUsd: { type: Number, default: 0 },
  steps: { type: Number, default: 1 },
  toolCalls: { type: Number, default: 0 },
  ok: { type: Boolean, default: true },
  blocked: { type: Boolean, default: false },
  errorCode: String,
  month: { type: String, index: true }, // YYYY-MM بتوقيت القاهرة
}, { timestamps: true });

aiUsageSchema.index({ officeId: 1, month: 1 });
aiUsageSchema.index({ officeId: 1, createdAt: -1 });

export const AiUsage = mongoose.model('AiUsage', aiUsageSchema);
