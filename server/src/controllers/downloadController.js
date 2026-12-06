/**
 * Downloads are authorized on the server. A signed token is minted only
 * after the entitlement check, and the file route checks again so a
 * refund issued in the meantime cannot still be downloaded.
 */
import { CV } from '../models/CV.js';
import { DownloadToken } from '../models/DownloadToken.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { randomToken, sha256 } from '../utils/tokens.js';
import { checkEntitlement } from '../services/entitlement.js';
import { cvToPdf } from '../services/pdf.js';
import { cvToDocx } from '../services/docx.js';
import { photoDataUri } from '../services/photo.js';

function assertOwner(cv, user) {
  if (!cv) throw new AppError('CV not found', 404, 'NOT_FOUND');
  if (String(cv.user) !== String(user._id) && user.role !== 'admin') {
    throw new AppError('CV not found', 404, 'NOT_FOUND');
  }
}

export const createDownload = asyncHandler(async (req, res) => {
  const format = req.body.format === 'docx' ? 'docx' : req.body.format === 'pdf' ? 'pdf' : '';
  if (!format) throw new AppError('Choose pdf or docx', 422, 'VALIDATION');
  const cv = await CV.findById(req.params.cvId);
  assertOwner(cv, req.user);
  const entitlement = checkEntitlement(req.user, cv._id);
  if (!entitlement.ok) {
    throw new AppError('Unlock this CV to download a clean PDF or DOCX.', 402, 'PAYMENT_REQUIRED');
  }
  await DownloadToken.deleteMany({ expiresAt: { $lt: new Date() } });
  const raw = randomToken(32);
  await DownloadToken.create({
    tokenHash: sha256(raw),
    user: req.user._id,
    cv: cv._id,
    format,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });
  res.json({
    success: true,
    data: { url: `/api/v1/download/file/${raw}`, expiresInSeconds: 600, format },
  });
});

export const fetchFile = asyncHandler(async (req, res) => {
  const row = await DownloadToken.findOne({ tokenHash: sha256(req.params.token) });
  if (!row || row.expiresAt < new Date()) throw new AppError('This download link has expired', 401, 'EXPIRED');
  const cv = await CV.findById(row.cv).select('+photoData');
  const { User } = await import('../models/User.js');
  const user = await User.findById(row.user);
  if (!cv || !user) throw new AppError('This download link has expired', 401, 'EXPIRED');
  assertOwner(cv, user);
  if (!checkEntitlement(user, cv._id).ok) {
    throw new AppError('Unlock this CV to download a clean file.', 402, 'PAYMENT_REQUIRED');
  }

  const filenameBase = (cv.title || 'cv').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 60) || 'cv';
  if (row.format === 'pdf') {
    const pdf = await cvToPdf(cv, { photoSrc: photoDataUri(cv) });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.pdf"`);
    res.send(pdf);
    return;
  }
  const docx = await cvToDocx(cv);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  res.setHeader('Content-Disposition', `attachment; filename="${filenameBase}.docx"`);
  res.send(docx);
});
