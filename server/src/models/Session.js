import mongoose from 'mongoose';

// جلسة واحدة لكل تسجيل دخول. عشان نقدر نبطلها فورًا عند الخروج أو عند قفل الحساب.
const sessionSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  officeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Office', required: true },
  userAgent: { type: String, default: '' },
  ip: { type: String, default: '' },
  revokedAt: Date,
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model('Session', sessionSchema);
