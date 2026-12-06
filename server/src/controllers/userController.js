/**
 * Profile, password change, GDPR export, and account erasure.
 * Invoices are anonymized rather than deleted, so accounting records remain.
 */
import bcrypt from 'bcrypt';
import { User } from '../models/User.js';
import { CV } from '../models/CV.js';
import { Payment } from '../models/Payment.js';
import { Subscription } from '../models/Subscription.js';
import { AIUsageLog } from '../models/AIUsageLog.js';
import { DownloadToken } from '../models/DownloadToken.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { presentUser } from '../services/users.js';
import { deletePhotoFile } from '../services/photo.js';

export const updateProfile = asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (name.length < 2 || name.length > 80) throw new AppError('Enter your name', 422, 'VALIDATION');
  req.user.name = name;
  await req.user.save();
  res.json({ success: true, data: { user: presentUser(req.user) } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+passwordHash +refreshTokens');
  const matches = await bcrypt.compare(req.body.currentPassword || '', user.passwordHash);
  if (!matches) throw new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
  const next = String(req.body.newPassword || '');
  if (next.length < 8 || next.length > 72 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) {
    throw new AppError('New password must be 8–72 characters and include a letter and a number', 422, 'VALIDATION');
  }
  user.passwordHash = await bcrypt.hash(next, 12);
  user.refreshTokens = [];
  await user.save();
  res.clearCookie('accessToken', { path: '/' });
  res.clearCookie('refreshToken', { path: '/api/v1/auth' });
  res.json({ success: true, data: { message: 'Password updated. Sign in again.' } });
});

export const exportData = asyncHandler(async (req, res) => {
  const [cvs, payments, usage] = await Promise.all([
    CV.find({ user: req.user._id }).lean(),
    Payment.find({ user: req.user._id }).lean(),
    AIUsageLog.find({ user: req.user._id }).lean(),
  ]);
  const payload = {
    exportedAt: new Date().toISOString(),
    user: presentUser(req.user),
    cvs: cvs.map((cv) => ({ ...cv, photoPath: undefined, photoData: undefined })),
    payments,
    aiUsage: usage,
  };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', 'attachment; filename="cvforge-export.json"');
  res.send(JSON.stringify(payload, null, 2));
});

export const deleteAccount = asyncHandler(async (req, res) => {
  if (req.body.confirmation !== 'DELETE') {
    throw new AppError('Type DELETE to confirm', 422, 'VALIDATION');
  }
  const user = await User.findById(req.user._id).select('+passwordHash');
  const matches = await bcrypt.compare(req.body.password || '', user.passwordHash);
  if (!matches) throw new AppError('Password is incorrect', 401, 'INVALID_CREDENTIALS');

  const cvs = await CV.find({ user: user._id });
  await Promise.all(cvs.map((cv) => deletePhotoFile(cv)));
  await CV.deleteMany({ user: user._id });
  await DownloadToken.deleteMany({ user: user._id });
  await AIUsageLog.deleteMany({ user: user._id });
  await Subscription.deleteMany({ user: user._id });
  await Payment.updateMany(
    { user: user._id },
    { $set: { user: null }, $unset: { cv: '' } },
  );
  await user.deleteOne();
  res.clearCookie('accessToken', { path: '/' });
  res.clearCookie('refreshToken', { path: '/api/v1/auth' });
  res.json({ success: true, data: { deleted: true } });
});
