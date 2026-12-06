/**
 * Payment signature checks and coupon math. No database, no network.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { verifyPaystackSignature, verifyStripeSignature } from '../src/services/payments/verify.js';
import { applyCoupon } from '../../shared/pricing.js';

test('Paystack signature matches the raw body HMAC', () => {
  const secret = 'sk_test_example';
  const body = JSON.stringify({ event: 'charge.success', data: { reference: 'cvf_1', amount: 4900 } });
  const signature = crypto.createHmac('sha512', secret).update(body).digest('hex');
  assert.equal(verifyPaystackSignature(body, signature, secret), true);
  assert.equal(verifyPaystackSignature(body, signature, 'other-secret'), false);
  assert.equal(verifyPaystackSignature(body, 'deadbeef', secret), false);
  assert.equal(verifyPaystackSignature('', signature, secret), false);
});

test('Paystack signature uses the raw bytes, not a re-serialized object', () => {
  const secret = 'sk_test_example';
  const raw = '{"a":1,"b":2}';
  const signature = crypto.createHmac('sha512', secret).update(raw).digest('hex');
  assert.equal(verifyPaystackSignature(Buffer.from(raw), signature, secret), true);
  assert.equal(verifyPaystackSignature('{"b":2,"a":1}', signature, secret), false);
});

test('Stripe signature checks timestamp and v1 HMAC', () => {
  const secret = 'whsec_example';
  const raw = '{"id":"evt_1"}';
  const now = 1_700_000_000;
  const expected = crypto.createHmac('sha256', secret).update(`${now}.${raw}`).digest('hex');
  const header = `t=${now},v1=${expected}`;
  assert.equal(verifyStripeSignature(raw, header, secret, now), true);
  assert.equal(verifyStripeSignature(raw, header, secret, now + 10_000), false);
  assert.equal(verifyStripeSignature(raw, `t=${now},v1=abcd`, secret, now), false);
});

test('applyCoupon respects expiry, plan, and use cap', () => {
  const coupon = { active: true, percentOff: 20, maxUses: 2, usedCount: 0, plans: ['annual'], expiresAt: null };
  const ok = applyCoupon(499, coupon, 'annual');
  assert.equal(ok.ok, true);
  assert.equal(ok.total, 399.2);
  assert.equal(applyCoupon(499, coupon, 'monthly').ok, false);
  assert.equal(applyCoupon(499, { ...coupon, usedCount: 2 }, 'annual').ok, false);
  assert.equal(applyCoupon(100, { ...coupon, expiresAt: '2000-01-01', plans: [] }, 'single').ok, false);
  const free = applyCoupon(49, { active: true, percentOff: 100, plans: [] }, 'single');
  assert.equal(free.total, 0);
});
