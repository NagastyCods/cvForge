/**
 * One checkout attempt. `reference` is the provider idempotency key.
 * Amount is stored in major units (e.g. cedis), never the minor-unit charge.
 */
import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  cv: { type: mongoose.Schema.Types.ObjectId, ref: 'CV', default: null },
  planId: { type: String, required: true },
  amount: { type: Number, required: true },
  currency: { type: String, required: true, default: 'GHS' },
  discount: { type: Number, default: 0 },
  couponCode: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending', index: true },
  provider: { type: String, enum: ['paystack', 'stripe', 'mock'], required: true },
  reference: { type: String, required: true, unique: true },
  authorizationUrl: { type: String, default: '' },
  paidAt: { type: Date },
  channel: { type: String, default: '' },
  failureReason: { type: String, default: '' },
  invoiceNumber: { type: String, default: '' },
  refund: {
    status: { type: String, enum: ['none', 'requested', 'approved', 'rejected'], default: 'none' },
    reason: { type: String, default: '' },
    requestedAt: { type: Date },
    resolvedAt: { type: Date },
  },
}, { timestamps: true });

export const Payment = mongoose.model('Payment', paymentSchema);
