/** Private feedback inbox. Submissions are not published as testimonials. */
import { Feedback } from '../models/Feedback.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { paginate, pageMeta } from '../utils/paginate.js';

export const submit = asyncHandler(async (req, res) => {
  const input = req.body || {};
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const message = String(input.message || '').trim();
  const rating = Number(input.rating);

  if (name.length > 80) throw new AppError('Name must be 80 characters or fewer', 422, 'VALIDATION');
  if (email.length > 160 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new AppError('Enter a valid email address', 422, 'VALIDATION');
  }
  if (message.length < 10 || message.length > 2000) {
    throw new AppError('Feedback must be 10–2000 characters', 422, 'VALIDATION');
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new AppError('Choose a rating from 1 to 5', 422, 'VALIDATION');
  }

  await Feedback.create({ name, email, message, rating });
  res.status(201).json({ success: true, data: { submitted: true } });
});

export const list = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const [rows, total] = await Promise.all([
    Feedback.find().sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Feedback.countDocuments(),
  ]);
  res.json({
    success: true,
    data: rows.map((row) => ({
      id: row._id,
      name: row.name,
      email: row.email,
      rating: row.rating,
      message: row.message,
      status: row.status,
      createdAt: row.createdAt,
    })),
    meta: pageMeta(page, limit, total),
  });
});

export const updateStatus = asyncHandler(async (req, res) => {
  const status = String(req.body?.status || '');
  if (!['reviewed', 'archived'].includes(status)) {
    throw new AppError('Choose a valid feedback status', 422, 'VALIDATION');
  }
  if (!/^[a-f0-9]{24}$/i.test(req.params.id || '')) {
    throw new AppError('Feedback not found', 404, 'NOT_FOUND');
  }
  const row = await Feedback.findByIdAndUpdate(
    req.params.id,
    { $set: { status } },
    { new: true, runValidators: true },
  );
  if (!row) throw new AppError('Feedback not found', 404, 'NOT_FOUND');
  res.json({ success: true, data: { id: row._id, status: row.status } });
});
