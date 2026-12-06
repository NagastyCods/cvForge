/**
 * Public user shape and plan expiry. Passwords never leave this module's callers.
 */
import config from '../config/env.js';
import { aiTier } from './entitlement.js';
import { limitFor } from './ai/index.js';
import { Subscription } from '../models/Subscription.js';

export async function syncPlan(user) {
  if (!user) return user;
  const expired = (user.plan === 'monthly' || user.plan === 'annual')
    && user.planExpiresAt
    && new Date(user.planExpiresAt).getTime() < Date.now();
  if (!expired) return user;
  user.plan = (user.unlockedCvs || []).length ? 'single' : 'free';
  user.planExpiresAt = null;
  await user.save();
  await Subscription.updateMany({ user: user._id, status: 'active' }, { status: 'expired' });
  return user;
}

export function presentUser(user) {
  const tier = aiTier(user);
  const limit = limitFor(user);
  const today = new Date().toISOString().slice(0, 10);
  const used = user.aiUsageDate === today ? user.aiUsageCount || 0 : 0;
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    plan: user.plan,
    planExpiresAt: user.planExpiresAt,
    unlockedCvs: user.unlockedCvs || [],
    suspended: Boolean(user.suspended),
    ai: { tier, used, limit, remaining: Math.max(0, limit - used) },
    createdAt: user.createdAt,
  };
}

export function devLink(pathAndQuery) {
  if (config.isProd) return undefined;
  return `${config.appUrl}${pathAndQuery}`;
}
