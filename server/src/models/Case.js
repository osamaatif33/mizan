import mongoose from 'mongoose';

const caseSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  caseNumber: { type: String, required: true },
  title: { type: String, required: true },
  court: String,
  type: { type: String, default: 'مدني' },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true },
  lawyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  opposingParty: String,
  status: { type: String, enum: ['active', 'won', 'lost', 'closed'], default: 'active' },
  nextHearingAt: Date,
  notes: String,
}, { timestamps: true });

caseSchema.index({ officeId: 1, caseNumber: 1 }, { unique: true });
caseSchema.index({ officeId: 1, status: 1, nextHearingAt: 1 });

export const Case = mongoose.model('Case', caseSchema);
