/**
 * Download entitlement. The client watermark is not trusted; this is.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEntitlement, aiTier, cvCreateLimit } from '../src/services/entitlement.js';

const now = new Date('2026-06-01T00:00:00Z');

test('free users cannot download', () => {
  const result = checkEntitlement({ role: 'user', plan: 'free', unlockedCvs: [] }, 'abc', now);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'payment_required');
});

test('an expired subscription does not entitle', () => {
  const result = checkEntitlement({
    role: 'user',
    plan: 'monthly',
    planExpiresAt: '2026-05-01T00:00:00Z',
    unlockedCvs: [],
  }, 'abc', now);
  assert.equal(result.ok, false);
});

test('a live annual plan unlocks every CV', () => {
  const result = checkEntitlement({
    role: 'user',
    plan: 'annual',
    planExpiresAt: '2027-01-01T00:00:00Z',
    unlockedCvs: [],
  }, 'any-id', now);
  assert.deepEqual(result, { ok: true, reason: 'subscription' });
});

test('a single purchase unlocks only that CV', () => {
  const user = { role: 'user', plan: 'free', unlockedCvs: ['cv_1'], planExpiresAt: null };
  assert.equal(checkEntitlement(user, 'cv_1', now).ok, true);
  assert.equal(checkEntitlement(user, 'cv_2', now).ok, false);
});

test('admins bypass the paywall and suspended users do not', () => {
  assert.equal(checkEntitlement({ role: 'admin', plan: 'free' }, 'x', now).reason, 'admin');
  assert.equal(checkEntitlement({ role: 'admin', suspended: true, plan: 'annual', planExpiresAt: '2027-01-01' }, 'x', now).ok, false);
});

test('AI tier and CV caps follow the plan', () => {
  assert.equal(aiTier({ role: 'user', plan: 'free', unlockedCvs: [] }, now), 'free');
  assert.equal(aiTier({ role: 'user', plan: 'free', unlockedCvs: ['a'] }, now), 'single');
  assert.equal(aiTier({
    role: 'user', plan: 'monthly', planExpiresAt: '2027-01-01', unlockedCvs: [],
  }, now), 'monthly');
  assert.equal(cvCreateLimit({ role: 'user', plan: 'free', unlockedCvs: [] }), 3);
  assert.equal(cvCreateLimit({ role: 'admin', plan: 'free' }), 100);
});
