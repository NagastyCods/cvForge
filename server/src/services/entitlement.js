/**
 * Who may download a clean CV. The client watermark is cosmetic;
 * this function is what the download route actually trusts.
 *
 * A user is entitled when:
 *  - they are an admin, or
 *  - they have an unexpired monthly/annual plan, or
 *  - this specific CV id is in unlockedCvs (single purchase).
 */
export function checkEntitlement(user, cvId, now = new Date()) {
  if (!user) return { ok: false, reason: 'auth' };
  if (user.suspended) return { ok: false, reason: 'suspended' };
  if (user.role === 'admin') return { ok: true, reason: 'admin' };

  const plan = user.plan;
  const expiry = user.planExpiresAt ? new Date(user.planExpiresAt) : null;
  const subscriptionLive = (plan === 'monthly' || plan === 'annual') && expiry && expiry.getTime() > now.getTime();
  if (subscriptionLive) return { ok: true, reason: 'subscription' };

  const unlocked = (user.unlockedCvs || []).map((id) => String(id));
  if (cvId && unlocked.includes(String(cvId))) return { ok: true, reason: 'single' };

  return { ok: false, reason: 'payment_required' };
}

/** Which daily AI cap applies. Single-CV buyers sit between free and Pro. */
export function aiTier(user, now = new Date()) {
  if (!user) return 'free';
  if (user.role === 'admin') return 'admin';
  const entitlement = checkEntitlement(user, null, now);
  if (entitlement.reason === 'subscription' && user.plan === 'annual') return 'annual';
  if (entitlement.reason === 'subscription' && user.plan === 'monthly') return 'monthly';
  if ((user.unlockedCvs || []).length > 0 || user.plan === 'single') return 'single';
  return 'free';
}

export function subscriptionActive(user, now = new Date()) {
  return user?.role === 'admin' || checkEntitlement(user, null, now).reason === 'subscription';
}

/** How many CV documents an account may keep. */
export function cvCreateLimit(user) {
  if (user?.role === 'admin') return 100;
  const tier = aiTier(user);
  if (tier === 'annual' || tier === 'monthly' || tier === 'admin') return 30;
  if (tier === 'single') return 10;
  return 3;
}
