/** First-party events. No IP address and no user id are stored. */
import mongoose from 'mongoose';

const analyticsSchema = new mongoose.Schema({
  event: { type: String, required: true, maxlength: 40, index: true },
  path: { type: String, default: '', maxlength: 120 },
}, { timestamps: true });

export const AnalyticsEvent = mongoose.model('AnalyticsEvent', analyticsSchema);
