import mongoose from 'mongoose';

const whatsappSchema = new mongoose.Schema({
  provider: { type: String, enum: ['mock', 'cloud'], default: 'mock' },
  phoneNumberId: String,
  wabaId: String,
  displayNumber: String,
  connectedAt: Date,
}, { _id: false });

const officeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  city: String,
  phone: String,
  plan: { type: String, default: 'trial' },
  aiMonthlyCapUsd: { type: Number, default: 5 }, // سقف تكلفة الـ AI في الشهر لكل مكتب (دولار)
  whatsapp: { type: whatsappSchema, default: () => ({}) },
}, { timestamps: true });

export const Office = mongoose.model('Office', officeSchema);
