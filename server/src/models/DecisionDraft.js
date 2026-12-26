import mongoose from 'mongoose';

const extractedSchema = new mongoose.Schema({
  result: String,
  decisionType: String,
  nextDate: Date,
  caseNumber: String,
  court: String,
  confidence: Number,
  fields: [String],
}, { _id: false });

const draftSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  caseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Case', index: true },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
  hearingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hearing' },
  sourceType: { type: String, enum: ['voice', 'image', 'text'], default: 'text' },
  rawText: String,
  transcript: String,
  mediaUrl: String,
  extracted: extractedSchema,
  clientMessage: String,
  status: { type: String, enum: ['pending', 'approved', 'sent', 'rejected'], default: 'pending', index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: Date,
  sentAt: Date,
}, { timestamps: true });

draftSchema.index({ officeId: 1, status: 1, createdAt: -1 });

export const DecisionDraft = mongoose.model('DecisionDraft', draftSchema);
