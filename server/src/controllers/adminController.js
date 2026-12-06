/**
 * Admin: users, revenue, coupons, pricing, template flags, AI spend, refunds.
 */
import { User } from '../models/User.js';
import { CV } from '../models/CV.js';
import { Payment } from '../models/Payment.js';
import { Coupon } from '../models/Coupon.js';
import { Template } from '../models/Template.js';
import { AIUsageLog } from '../models/AIUsageLog.js';
import { AnalyticsEvent } from '../models/AnalyticsEvent.js';
import { Setting } from '../models/Setting.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { paginate, pageMeta } from '../utils/paginate.js';
import { adminResolveRefund, presentPayment } from './paymentController.js';
import { DEFAULT_PRICING } from '../../../shared/pricing.js';

export const stats = asyncHandler(async (req, res) => {
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const [users, cvs, payments, revenue, byDay, templates, ai, events] = await Promise.all([
    User.countDocuments(),
    CV.countDocuments(),
    Payment.countDocuments({ status: 'success' }),
    Payment.aggregate([
      { $match: { status: 'success' } },
      { $group: { _id: '$currency', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: { status: 'success', paidAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    CV.aggregate([{ $group: { _id: '$templateId', count: { $sum: 1 } } }]),
    AIUsageLog.aggregate([
      { $group: { _id: '$action', calls: { $sum: 1 }, cost: { $sum: '$costUsd' } } },
    ]),
    AnalyticsEvent.countDocuments(),
  ]);
  const today = new Date().toISOString().slice(0, 10);
  const aiToday = await AIUsageLog.countDocuments({ createdAt: { $gte: new Date(`${today}T00:00:00.000Z`) } });
  res.json({
    success: true,
    data: {
      users,
      cvs,
      payments,
      revenue,
      revenueByDay: byDay,
      templateUsage: templates,
      aiByAction: ai,
      aiCallsToday: aiToday,
      analyticsEvents: events,
    },
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const q = String(req.query.q || '').trim();
  const filter = q ? { $or: [{ email: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }, { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }] } : {};
  const [rows, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: rows.map((user) => ({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      plan: user.plan,
      planExpiresAt: user.planExpiresAt,
      emailVerified: user.emailVerified,
      suspended: user.suspended,
      createdAt: user.createdAt,
    })),
    meta: pageMeta(page, limit, total),
  });
});

export const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
  if (req.body.role && ['user', 'admin'].includes(req.body.role)) {
    if (String(user._id) === String(req.user._id) && req.body.role !== 'admin') {
      throw new AppError('You cannot remove your own admin access', 400, 'VALIDATION');
    }
    user.role = req.body.role;
  }
  if (typeof req.body.suspended === 'boolean') {
    if (String(user._id) === String(req.user._id)) throw new AppError('You cannot suspend yourself', 400, 'VALIDATION');
    user.suspended = req.body.suspended;
  }
  if (req.body.plan && ['free', 'single', 'monthly', 'annual'].includes(req.body.plan)) {
    user.plan = req.body.plan;
    if (req.body.plan === 'monthly' || req.body.plan === 'annual') {
      const end = new Date();
      if (req.body.plan === 'annual') end.setFullYear(end.getFullYear() + 1);
      else end.setMonth(end.getMonth() + 1);
      user.planExpiresAt = end;
    } else {
      user.planExpiresAt = null;
    }
  }
  await user.save();
  res.json({ success: true, data: { id: user._id, role: user.role, plan: user.plan, suspended: user.suspended } });
});

export const listPayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const [rows, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'email name').lean(),
    Payment.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: rows.map((row) => ({ ...presentPayment(row), userEmail: row.user?.email || 'deleted' })),
    meta: pageMeta(page, limit, total),
  });
});

export const resolveRefund = asyncHandler(async (req, res) => {
  const decision = req.body.decision === 'approved' ? 'approved' : 'rejected';
  const payment = await adminResolveRefund(req.params.id, decision);
  res.json({ success: true, data: presentPayment(payment) });
});

export const listCoupons = asyncHandler(async (_req, res) => {
  const rows = await Coupon.find().sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: rows });
});

export const upsertCoupon = asyncHandler(async (req, res) => {
  const code = String(req.body.code || '').toUpperCase().trim();
  if (!/^[A-Z0-9-]{3,20}$/.test(code)) throw new AppError('Use 3–20 letters, numbers, or hyphens', 422, 'VALIDATION');
  const percentOff = Number(req.body.percentOff);
  if (!Number.isFinite(percentOff) || percentOff < 1 || percentOff > 100) {
    throw new AppError('Percent off must be between 1 and 100', 422, 'VALIDATION');
  }
  const coupon = await Coupon.findOneAndUpdate(
    { code },
    {
      code,
      percentOff,
      maxUses: Math.max(0, Number(req.body.maxUses) || 0),
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      active: req.body.active !== false,
      plans: Array.isArray(req.body.plans) ? req.body.plans.filter((id) => ['single', 'monthly', 'annual'].includes(id)) : [],
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  res.json({ success: true, data: coupon });
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  await Coupon.deleteOne({ _id: req.params.id });
  res.json({ success: true, data: { deleted: true } });
});

export const getPricingAdmin = asyncHandler(async (_req, res) => {
  const doc = await Setting.findOne({ key: 'pricing' }).lean();
  res.json({ success: true, data: doc?.value || DEFAULT_PRICING });
});

export const updatePricing = asyncHandler(async (req, res) => {
  const currency = String(req.body.currency || 'GHS').toUpperCase().slice(0, 3);
  if (!/^[A-Z]{3}$/.test(currency)) throw new AppError('Currency must be a 3-letter code', 422, 'VALIDATION');
  const incoming = Array.isArray(req.body.plans) ? req.body.plans : [];
  const plans = ['single', 'monthly', 'annual'].map((id) => {
    const found = incoming.find((plan) => plan.id === id) || {};
    const price = Number(found.price);
    if (!Number.isFinite(price) || price < 0 || price > 100000) {
      throw new AppError(`Invalid price for ${id}`, 422, 'VALIDATION');
    }
    const defaults = DEFAULT_PRICING.plans.find((plan) => plan.id === id);
    return {
      id,
      name: String(found.name || defaults.name).slice(0, 40),
      price: Math.round(price * 100) / 100,
      interval: defaults.interval,
      active: found.active !== false,
      description: String(found.description || defaults.description).slice(0, 180),
    };
  });
  const value = { currency, guaranteeDays: 7, plans };
  await Setting.findOneAndUpdate({ key: 'pricing' }, { key: 'pricing', value }, { upsert: true });
  res.json({ success: true, data: value });
});

export const listTemplatesAdmin = asyncHandler(async (_req, res) => {
  const rows = await Template.find().sort({ sort: 1 }).lean();
  res.json({ success: true, data: rows });
});

export const updateTemplate = asyncHandler(async (req, res) => {
  const row = await Template.findOne({ key: req.params.key });
  if (!row) throw new AppError('Template not found', 404, 'NOT_FOUND');
  if (typeof req.body.enabled === 'boolean') row.enabled = req.body.enabled;
  await row.save();
  res.json({ success: true, data: row });
});

export const aiUsage = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const [rows, total, sum] = await Promise.all([
    AIUsageLog.find().sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'email').lean(),
    AIUsageLog.countDocuments(),
    AIUsageLog.aggregate([{ $group: { _id: null, cost: { $sum: '$costUsd' }, calls: { $sum: 1 } } }]),
  ]);
  res.json({
    success: true,
    data: rows.map((row) => ({
      id: row._id,
      action: row.action,
      provider: row.provider,
      fallback: row.fallback,
      tokensIn: row.tokensIn,
      tokensOut: row.tokensOut,
      costUsd: row.costUsd,
      email: row.user?.email || 'deleted',
      createdAt: row.createdAt,
    })),
    meta: { ...pageMeta(page, limit, total), totals: sum[0] || { cost: 0, calls: 0 } },
  });
});
