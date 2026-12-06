/**
 * Checkout, signed webhooks, coupon checks, invoice history, refund requests.
 * Amounts are computed on the server. The return page re-checks the provider
 * so a forged redirect cannot unlock a CV.
 */
import crypto from 'crypto';
import { Payment } from '../models/Payment.js';
import { Coupon } from '../models/Coupon.js';
import { CV } from '../models/CV.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { paginate, pageMeta } from '../utils/paginate.js';
import { applyCoupon } from '../../../shared/pricing.js';
import { findPlan, getPricing } from '../services/payments/catalog.js';
import { getPaymentProvider } from '../services/payments/provider.js';
import { finalizePayment, revokeEntitlement } from '../services/payments/fulfill.js';
import { sendRefundUpdate } from '../services/email.js';
import { logger } from '../utils/logger.js';
import config from '../config/env.js';

export const pricing = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await getPricing() });
});

export const validateCoupon = asyncHandler(async (req, res) => {
  const pricingDoc = await getPricing();
  const plan = findPlan(pricingDoc, req.body.planId);
  if (!plan) throw new AppError('Unknown plan', 404, 'PLAN');
  const coupon = await Coupon.findOne({ code: String(req.body.code || '').toUpperCase().trim() });
  const applied = applyCoupon(plan.price, coupon, plan.id);
  if (!applied.ok) throw new AppError(applied.error, 400, 'COUPON');
  res.json({
    success: true,
    data: { currency: pricingDoc.currency, price: plan.price, discount: applied.discount, total: applied.total, percentOff: applied.percentOff },
  });
});

export const createCheckout = asyncHandler(async (req, res) => {
  const pricingDoc = await getPricing();
  const plan = findPlan(pricingDoc, req.body.planId);
  if (!plan) throw new AppError('Unknown plan', 404, 'PLAN');
  if (!['single', 'monthly', 'annual'].includes(plan.id)) {
    throw new AppError('Unknown plan', 404, 'PLAN');
  }

  let cv = null;
  if (plan.id === 'single') {
    if (!req.body.cvId) throw new AppError('Choose which CV to unlock', 422, 'VALIDATION');
    cv = await CV.findOne({ _id: req.body.cvId, user: req.user._id });
    if (!cv) throw new AppError('CV not found', 404, 'NOT_FOUND');
  }

  let discount = 0;
  let total = plan.price;
  let couponCode = '';
  if (req.body.couponCode) {
    const coupon = await Coupon.findOne({ code: String(req.body.couponCode).toUpperCase().trim() });
    const applied = applyCoupon(plan.price, coupon, plan.id);
    if (!applied.ok) throw new AppError(applied.error, 400, 'COUPON');
    discount = applied.discount;
    total = applied.total;
    couponCode = coupon.code;
  }

  const reference = `cvf_${crypto.randomBytes(8).toString('hex')}`;
  const payment = await Payment.create({
    user: req.user._id,
    cv: cv?._id || null,
    planId: plan.id,
    amount: total,
    currency: pricingDoc.currency || 'GHS',
    discount,
    couponCode,
    status: 'pending',
    provider: config.payments.mode === 'mock' ? 'mock' : (config.payments.provider === 'stripe' ? 'stripe' : 'paystack'),
    reference,
    invoiceNumber: `INV-${new Date().getFullYear()}-${reference.slice(-8).toUpperCase()}`,
  });

  if (total <= 0) {
    const done = await finalizePayment(reference, { amount: 0, channel: 'coupon' });
    res.json({ success: true, data: { free: true, reference, paymentId: done.payment?._id } });
    return;
  }

  const provider = getPaymentProvider();
  const session = await provider.initializeCheckout({
    email: req.user.email,
    amount: total,
    currency: pricingDoc.currency || 'GHS',
    reference,
    callbackUrl: `${config.appUrl}/checkout/return`,
    metadata: { planId: plan.id, userId: String(req.user._id), cvId: cv ? String(cv._id) : '', paymentId: String(payment._id) },
  });
  payment.authorizationUrl = session.url;
  await payment.save();
  res.json({
    success: true,
    data: { reference, authorizationUrl: session.url, amount: total, currency: payment.currency },
  });
});

export const verifyReturn = asyncHandler(async (req, res) => {
  const reference = String(req.body.reference || '');
  const payment = await Payment.findOne({ reference, user: req.user._id });
  if (!payment) throw new AppError('Unknown payment', 404, 'NOT_FOUND');
  if (payment.status === 'success') {
    res.json({ success: true, data: { status: 'success', planId: payment.planId, cvId: payment.cv } });
    return;
  }
  const provider = getPaymentProvider();
  const observed = await provider.verifyTransaction(reference, payment.amount, payment.currency, req.body.sessionId);
  const done = await finalizePayment(reference, observed);
  if (!done.ok) throw new AppError(done.message || 'Payment failed', done.status || 402, 'PAYMENT_FAILED');
  res.json({ success: true, data: { status: 'success', planId: payment.planId, cvId: payment.cv } });
});

export const webhook = asyncHandler(async (req, res) => {
  const provider = getPaymentProvider();
  const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
  let ok = false;
  let reference = '';
  let observed = {};

  if (config.payments.provider === 'stripe' && config.payments.mode !== 'mock') {
    ok = provider.verifyWebhook(raw, req.get('stripe-signature'));
    const event = req.body || {};
    const session = event.data?.object || {};
    reference = session.client_reference_id || session.metadata?.reference || '';
    observed = { amount: session.amount_total, channel: 'card' };
    if (event.type && event.type !== 'checkout.session.completed') {
      res.json({ received: true });
      return;
    }
  } else if (config.payments.mode !== 'mock') {
    ok = provider.verifyWebhook(raw, req.get('x-paystack-signature'));
    const data = req.body?.data || {};
    reference = data.reference || '';
    observed = { amount: data.amount, channel: data.channel || '' };
    if (req.body?.event && req.body.event !== 'charge.success') {
      res.json({ received: true });
      return;
    }
  } else {
    res.status(404).json({ success: false, error: { message: 'Webhooks are disabled in mock mode', code: 'MOCK' } });
    return;
  }

  if (!ok) {
    logger.warn('Rejected payment webhook: bad signature');
    res.status(400).json({ success: false, error: { message: 'Invalid signature', code: 'SIGNATURE' } });
    return;
  }
  if (reference) await finalizePayment(reference, observed);
  res.json({ received: true });
});

export const history = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paginate(req.query);
  const filter = { user: req.user._id };
  const [rows, total] = await Promise.all([
    Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Payment.countDocuments(filter),
  ]);
  res.json({
    success: true,
    data: rows.map(presentPayment),
    meta: pageMeta(page, limit, total),
  });
});

export const requestRefund = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ _id: req.params.id, user: req.user._id, status: 'success' });
  if (!payment) throw new AppError('Payment not found', 404, 'NOT_FOUND');
  const age = Date.now() - new Date(payment.paidAt || payment.createdAt).getTime();
  const windowMs = 7 * 24 * 60 * 60 * 1000;
  if (age > windowMs) throw new AppError('The 7-day money-back window has passed', 400, 'REFUND_WINDOW');
  if (payment.refund?.status === 'requested' || payment.refund?.status === 'approved') {
    throw new AppError('A refund is already in progress', 409, 'CONFLICT');
  }
  payment.refund = {
    status: 'requested',
    reason: String(req.body.reason || '').slice(0, 500),
    requestedAt: new Date(),
  };
  await payment.save();
  res.json({ success: true, data: presentPayment(payment) });
});

export function presentPayment(payment) {
  return {
    id: payment._id,
    planId: payment.planId,
    amount: payment.amount,
    currency: payment.currency,
    discount: payment.discount,
    status: payment.status,
    reference: payment.reference,
    invoiceNumber: payment.invoiceNumber,
    paidAt: payment.paidAt,
    createdAt: payment.createdAt,
    channel: payment.channel,
    cvId: payment.cv,
    refund: payment.refund || { status: 'none' },
  };
}

export async function adminResolveRefund(paymentId, decision) {
  const payment = await Payment.findById(paymentId);
  if (!payment) throw new AppError('Payment not found', 404, 'NOT_FOUND');
  if (decision === 'approved') {
    payment.refund.status = 'approved';
    payment.refund.resolvedAt = new Date();
    await payment.save();
    await revokeEntitlement(payment);
  } else {
    payment.refund.status = 'rejected';
    payment.refund.resolvedAt = new Date();
    await payment.save();
  }
  const user = await User.findById(payment.user);
  if (user) sendRefundUpdate(user, payment, decision).catch(() => {});
  return payment;
}
