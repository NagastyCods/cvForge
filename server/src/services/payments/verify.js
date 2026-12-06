/**
 * Pure signature checks for Paystack and Stripe webhooks.
 * These do not touch the network or the database, so unit tests can
 * cover them without credentials.
 *
 * Paystack: HMAC-SHA512 of the raw body, hex, compared to x-paystack-signature.
 * Stripe: header "t=<unix>,v1=<hex hmac sha256 of `${t}.${rawBody}`>".
 */
import crypto from 'crypto';

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length === 0 || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function verifyPaystackSignature(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false;
  const payload = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody));
  const hash = crypto.createHmac('sha512', secret).update(payload).digest('hex');
  return safeEqual(hash, String(signature).trim());
}

export function verifyStripeSignature(rawBody, header, secret, nowSeconds = Math.floor(Date.now() / 1000), tolerance = 300) {
  if (!rawBody || !header || !secret) return false;
  const parts = Object.fromEntries(String(header).split(',').map((piece) => {
    const [key, ...rest] = piece.split('=');
    return [key, rest.join('=')];
  }));
  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1 || !/^\d+$/.test(timestamp)) return false;
  const age = Math.abs(nowSeconds - Number(timestamp));
  if (age > tolerance) return false;
  const payload = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody);
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return safeEqual(expected, v1);
}
