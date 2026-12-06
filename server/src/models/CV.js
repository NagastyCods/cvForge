/**
 * A CV document. `content` follows the shared JSON schema.
 * `versions` stores previous snapshots so the user can restore them.
 */
import mongoose from 'mongoose';

const versionSchema = new mongoose.Schema({
  label: { type: String, default: '', maxlength: 80 },
  content: { type: mongoose.Schema.Types.Mixed, required: true },
  theme: { type: mongoose.Schema.Types.Mixed, default: {} },
  templateId: { type: String, default: 'classic' },
  sectionOrder: { type: [String], default: [] },
  hiddenSections: { type: [String], default: [] },
  savedAt: { type: Date, default: Date.now },
}, { timestamps: false });

const cvSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, unique: true, sparse: true, maxlength: 60 },
  isPublic: { type: Boolean, default: false },
  templateId: { type: String, default: 'classic' },
  theme: { type: mongoose.Schema.Types.Mixed, default: {} },
  content: { type: mongoose.Schema.Types.Mixed, required: true },
  sectionOrder: { type: [String], default: [] },
  hiddenSections: { type: [String], default: [] },
  photoPath: { type: String, default: '' },
  photoMime: { type: String, default: '' },
  photoData: { type: Buffer, select: false },
  completeness: { type: Number, default: 0 },
  versions: { type: [versionSchema], default: [] },
  coverLetter: {
    content: { type: String, default: '' },
    role: { type: String, default: '' },
    company: { type: String, default: '' },
    updatedAt: { type: Date },
  },
}, { timestamps: true });

cvSchema.index({ user: 1, updatedAt: -1 });

export const CV = mongoose.model('CV', cvSchema);
