/** Short-lived download credential. Only the hash is stored. */
import mongoose from 'mongoose';

const downloadTokenSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  cv: { type: mongoose.Schema.Types.ObjectId, ref: 'CV', required: true },
  format: { type: String, enum: ['pdf', 'docx'], required: true },
  expiresAt: { type: Date, required: true, index: true },
}, { timestamps: true });

export const DownloadToken = mongoose.model('DownloadToken', downloadTokenSchema);
