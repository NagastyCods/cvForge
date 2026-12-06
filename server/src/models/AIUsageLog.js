/** One row per AI call, used for the admin cost view and the user's meter. */
import mongoose from 'mongoose';

const aiUsageSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  action: { type: String, required: true },
  provider: { type: String, default: 'fallback' },
  tokensIn: { type: Number, default: 0 },
  tokensOut: { type: Number, default: 0 },
  costUsd: { type: Number, default: 0 },
  fallback: { type: Boolean, default: false },
}, { timestamps: true });

export const AIUsageLog = mongoose.model('AIUsageLog', aiUsageSchema);
