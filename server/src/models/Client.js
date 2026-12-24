import mongoose from 'mongoose';

const clientSchema = new mongoose.Schema({
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true, index: true },
  name: { type: String, required: true },
  phone: { type: String, required: true },
  notes: String,
}, { timestamps: true });

clientSchema.index({ officeId: 1, phone: 1 });

export const Client = mongoose.model('Client', clientSchema);
