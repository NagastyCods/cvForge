/**
 * Public CV page data. Only documents the owner marked public are returned.
 * Photo bytes are served only for a public CV.
 */
import { CV } from '../models/CV.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hasPhoto, readPhotoBuffer } from '../services/photo.js';

function presentPublic(cv) {
  return {
    title: cv.title,
    templateId: cv.templateId,
    theme: cv.theme,
    content: cv.content,
    sectionOrder: cv.sectionOrder,
    hiddenSections: cv.hiddenSections,
    photoUrl: hasPhoto(cv) ? `/api/v1/public/${cv.slug}/photo` : '',
  };
}

export const publicCv = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const cv = await CV.findOne({ slug, isPublic: true });
  if (!cv) throw new AppError('This CV is not public', 404, 'NOT_FOUND');
  res.json({ success: true, data: presentPublic(cv) });
});

export const publicPhoto = asyncHandler(async (req, res) => {
  const cv = await CV.findOne({ slug: String(req.params.slug || '').toLowerCase(), isPublic: true }).select('+photoData');
  const buf = readPhotoBuffer(cv);
  if (!buf) throw new AppError('No photo', 404, 'NOT_FOUND');
  res.setHeader('Content-Type', cv.photoMime || 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(buf);
});
