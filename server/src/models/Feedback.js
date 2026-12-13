/** Private customer feedback submitted through the public site form. */
import mongoose from 'mongoose';

const feedbackSchema = new mongoose.Schema({
  name: { type: String, default: '', trim: true, maxlength: 80 },
  email: { type: String, default: '', trim: true, lowercase: true, maxlength: 160 },
  rating: { type: Number, required: true, min: 1, max: 5 },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['new', 'reviewed', 'archived'], default: 'new', index: true },
}, { timestamps: true });

feedbackSchema.index({ createdAt: -1 });

export const Feedback = mongoose.model('Feedback', feedbackSchema);
