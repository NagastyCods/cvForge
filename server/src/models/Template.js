/** Catalog entry. Rendering lives in shared/templates; this row controls availability. */
import mongoose from 'mongoose';

const templateSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  supportsPhoto: { type: Boolean, default: false },
  enabled: { type: Boolean, default: true },
  sort: { type: Number, default: 0 },
}, { timestamps: true });

export const Template = mongoose.model('Template', templateSchema);
