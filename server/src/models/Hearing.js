import mongoose from 'mongoose';

const hearingSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  caseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Case', required: true, index: true },
  date: { type: Date, required: true },
  court: String,
  purpose: String,
  result: String,
  nextDate: Date,
  decisionText: String,
  source: { type: String, enum: ['voice', 'image', 'text', 'manual'], default: 'manual' },
}, { timestamps: true });

hearingSchema.index({ officeId: 1, caseId: 1, date: -1 });

export const Hearing = mongoose.model('Hearing', hearingSchema);
