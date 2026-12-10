/**
 * Idempotent unlock. Webhook and the return-page verify both call this.
 * A reference can succeed only once, so retries do not double-grant.
 */
import { Payment } from '../../models/Payment.js';
import { User } from '../../models/User.js';
import { Subscription } from '../../models/Subscription.js';
import { Coupon } from '../../models/Coupon.js';
import { sendReceipt } from '../email.js';
import { logger } from '../../utils/logger.js';

function addInterval(date, planId) {
  const next = new Date(date);
  if (planId === 'annual') next.setFullYear(next.getFullYear() + 1);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

export async function grantEntitlement(payment) {
  const user = await User.findById(payment.user);
  if (!user) return;

  if (payment.planId === 'single' && payment.cv) {
    await User.updateOne({ _id: user._id }, { $addToSet: { unlockedCvs: payment.cv } });
  }

  if (payment.planId === 'monthly' || payment.planId === 'annual') {
    const start = user.planExpiresAt && user.planExpiresAt > new Date() ? user.planExpiresAt : new Date();
    const end = addInterval(start, payment.planId);
    user.plan = payment.planId;
    user.planExpiresAt = end;
    await user.save();
    await Subscription.findOneAndUpdate(
      { user: user._id, status: 'active' },
      { user: user._id, planId: payment.planId, status: 'active', currentPeriodEnd: end, provider: payment.provider },
      { upsert: true, new: true },
    );
  }

  if (payment.couponCode) {
    await Coupon.updateOne(
      { code: payment.couponCode },
      { $inc: { usedCount: 1 } },
    );
  }
}

export async function finalizePayment(reference, observed = {}) {
  const payment = await Payment.findOne({ reference });
  if (!payment) return { ok: false, status: 404, message: 'Unknown payment' };
  if (payment.status === 'success') return { ok: true, already: true, payment };

  if (observed.amount != null) {
    const expectedMinor = Math.round(payment.amount * 100);
    if (Number(observed.amount) !== expectedMinor) {
      payment.status = 'failed';
      payment.failureReason = 'amount_mismatch';
      await payment.save();
      return { ok: false, status: 400, message: 'Paid amount did not match the invoice' };
    }
  }
  if (observed.currency && String(observed.currency).toUpperCase() !== String(payment.currency).toUpperCase()) {
    payment.status = 'failed';
    payment.failureReason = 'currency_mismatch';
    await payment.save();
    return { ok: false, status: 400, message: 'Paid currency did not match the invoice' };
  }

  const updated = await Payment.findOneAndUpdate(
    { _id: payment._id, status: 'pending' },
    {
      $set: {
        status: 'success',
        paidAt: new Date(),
        channel: observed.channel || '',
        invoiceNumber: payment.invoiceNumber || `INV-${new Date().getFullYear()}-${String(payment.reference).slice(-8).toUpperCase()}`,
      },
    },
    { new: true },
  );
  if (!updated) {
    const current = await Payment.findById(payment._id);
    return { ok: current?.status === 'success', already: true, payment: current };
  }

  await grantEntitlement(updated);
  const user = await User.findById(updated.user);
  if (user) {
    sendReceipt(user, updated).catch((err) => logger.error('Receipt email failed', { message: err.message }));
  }
  return { ok: true, payment: updated };
}

export async function revokeEntitlement(payment) {
  if (payment.planId === 'single' && payment.cv) {
    await User.updateOne({ _id: payment.user }, { $pull: { unlockedCvs: payment.cv } });
    return;
  }
  if (payment.planId === 'monthly' || payment.planId === 'annual') {
    const user = await User.findById(payment.user);
    const stillUnlocked = (user?.unlockedCvs || []).length > 0;
    await User.updateOne(
      { _id: payment.user },
      { $set: { plan: stillUnlocked ? 'single' : 'free', planExpiresAt: null } },
    );
    await Subscription.updateMany({ user: payment.user, status: 'active' }, { status: 'cancelled' });
  }
}
