import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  percentOff: { type: Number, required: true, min: 1, max: 100 },
  maxUses: { type: Number, default: 0 },
  usedCount: { type: Number, default: 0 },
  expiresAt: { type: Date, default: null },
  active: { type: Boolean, default: true },
  plans: { type: [String], default: [] },
}, { timestamps: true });

export const Coupon = mongoose.model('Coupon', couponSchema);
