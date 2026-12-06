/** Active recurring plan. Single-CV purchases do not create a subscription. */
import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  planId: { type: String, enum: ['monthly', 'annual'], required: true },
  status: { type: String, enum: ['active', 'expired', 'cancelled'], default: 'active' },
  currentPeriodEnd: { type: Date, required: true },
  provider: { type: String, default: 'paystack' },
}, { timestamps: true });

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
