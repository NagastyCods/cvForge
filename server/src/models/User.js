/**
 * Account, session hashes, plan, and the daily AI counter.
 * Secrets (password, reset tokens, refresh hashes) are select:false.
 */
import mongoose from 'mongoose';

const refreshSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  emailVerified: { type: Boolean, default: false },
  emailVerifyTokenHash: { type: String, select: false },
  emailVerifyExpires: { type: Date, select: false },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  refreshTokens: { type: [refreshSchema], default: [], select: false },
  plan: { type: String, enum: ['free', 'single', 'monthly', 'annual'], default: 'free' },
  planExpiresAt: { type: Date, default: null },
  unlockedCvs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CV' }],
  aiUsageDate: { type: String, default: '' },
  aiUsageCount: { type: Number, default: 0 },
  suspended: { type: Boolean, default: false },
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
