import mongoose from 'mongoose';

const messageLogSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
  caseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Case' },
  direction: { type: String, enum: ['in', 'out'], default: 'out' },
  to: String,
  body: String,
  templateName: String,
  provider: { type: String, default: 'mock' },
  status: { type: String, default: 'sent' },
  providerMessageId: String,
}, { timestamps: true });

messageLogSchema.index({ officeId: 1, clientId: 1, createdAt: -1 });
messageLogSchema.index({ officeId: 1, createdAt: -1 });

export const MessageLog = mongoose.model('MessageLog', messageLogSchema);
