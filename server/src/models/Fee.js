import mongoose from 'mongoose';

const feeSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  caseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Case', required: true },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'EGP' },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: ['due', 'paid', 'overdue'], default: 'due' },
  paidAt: Date,
  lastReminderAt: Date,
  remindersSent: { type: Number, default: 0 },
}, { timestamps: true });

feeSchema.index({ officeId: 1, status: 1, dueDate: 1 });

export const Fee = mongoose.model('Fee', feeSchema);
