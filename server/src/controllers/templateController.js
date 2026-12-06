/** Enabled templates for the builder. Admins manage the enabled flag separately. */
import { Template } from '../models/Template.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { TEMPLATE_META } from '../../../shared/templates/render.js';

export const listTemplates = asyncHandler(async (req, res) => {
  const rows = await Template.find({ enabled: true }).sort({ sort: 1 }).lean();
  const data = rows.length
    ? rows.map((row) => ({
      id: row.key,
      name: row.name,
      description: row.description,
      supportsPhoto: row.supportsPhoto,
    }))
    : TEMPLATE_META;
  res.json({ success: true, data });
});
