/**
 * Default price list. Admins can override amounts in the database.
 * Amounts are major currency units (cedis, not pesewas).
 */
export const DEFAULT_PRICING = {
  currency: 'GHS',
  guaranteeDays: 7,
  plans: [
    {
      id: 'single',
      name: 'Single CV',
      price: 49,
      interval: 'once',
      active: true,
      description: 'Unlock PDF and DOCX for one CV. Yours to keep.',
    },
    {
      id: 'monthly',
      name: 'Pro Monthly',
      price: 79,
      interval: 'month',
      active: true,
      description: 'Every template, clean downloads, and a higher AI limit.',
    },
    {
      id: 'annual',
      name: 'Pro Annual',
      price: 499,
      interval: 'year',
      active: true,
      description: 'A year of Pro for less than the cost of two months.',
    },
  ],
};

export function minorUnits(amount) {
  return Math.round(Number(amount) * 100);
}

/**
 * Apply a coupon to a major-unit price.
 * Pure function — used by checkout and by unit tests.
 */
export function applyCoupon(amount, coupon, planId, now = new Date()) {
  const price = Math.round(Number(amount) * 100) / 100;
  if (!coupon || coupon.active === false) return { ok: false, error: 'Invalid coupon' };
  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) return { ok: false, error: 'Coupon expired' };
  if (coupon.maxUses && Number(coupon.usedCount || 0) >= Number(coupon.maxUses)) {
    return { ok: false, error: 'Coupon fully used' };
  }
  const plans = coupon.plans || [];
  if (plans.length && !plans.includes(planId)) return { ok: false, error: 'Coupon not valid for this plan' };
  const percent = Math.min(100, Math.max(0, Number(coupon.percentOff) || 0));
  const discount = Math.round(price * (percent / 100) * 100) / 100;
  const total = Math.max(0, Math.round((price - discount) * 100) / 100);
  return { ok: true, discount, total, percentOff: percent };
}
