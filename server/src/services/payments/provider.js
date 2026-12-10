/**
 * Payment provider boundary. Checkout code talks to this module only.
 * Set PAYMENT_PROVIDER=stripe to swap the implementation.
 * PAYMENTS_MODE=mock skips the network and returns a local return URL
 * (development only — production boot refuses mock mode).
 */
import config from '../../config/env.js';
import { minorUnits } from '../../../../shared/pricing.js';
import { AppError } from '../../utils/AppError.js';
import { verifyPaystackSignature, verifyStripeSignature } from './verify.js';

async function paystackInitialize({ email, amount, currency, reference, callbackUrl, metadata }) {
  const response = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.payments.paystackSecret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      amount: minorUnits(amount),
      currency,
      reference,
      callback_url: callbackUrl,
      metadata,
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.status) {
    throw new AppError(body.message || 'Paystack could not start checkout', 502, 'PAYMENT_PROVIDER');
  }
  return { url: body.data.authorization_url, reference: body.data.reference };
}

async function paystackVerify(reference) {
  const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${config.payments.paystackSecret}` },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.data?.status !== 'success') {
    throw new AppError('Payment was not successful', 402, 'PAYMENT_FAILED');
  }
  if (body.data.reference && body.data.reference !== reference) {
    throw new AppError('Payment reference mismatch', 400, 'PAYMENT_FAILED');
  }
  return {
    amount: body.data.amount,
    currency: body.data.currency,
    channel: body.data.channel || '',
    reference: body.data.reference,
  };
}

async function stripeInitialize({ email, amount, currency, reference, callbackUrl, metadata }) {
  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('customer_email', email);
  params.set('success_url', `${callbackUrl}?reference=${encodeURIComponent(reference)}&session_id={CHECKOUT_SESSION_ID}`);
  params.set('cancel_url', `${config.appUrl}/checkout?cancelled=1`);
  params.set('client_reference_id', reference);
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', currency.toLowerCase());
  params.set('line_items[0][price_data][unit_amount]', String(minorUnits(amount)));
  params.set('line_items[0][price_data][product_data][name]', `CVForge ${metadata.planId}`);
  params.set('metadata[reference]', reference);
  params.set('metadata[planId]', metadata.planId || '');
  params.set('metadata[userId]', metadata.userId || '');
  params.set('metadata[cvId]', metadata.cvId || '');

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.payments.stripeSecret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AppError(body.error?.message || 'Stripe could not start checkout', 502, 'PAYMENT_PROVIDER');
  }
  return { url: body.url, reference };
}

async function stripeVerify(reference, _amount, _currency, sessionId) {
  if (!sessionId) throw new AppError('Missing Stripe session id', 400, 'PAYMENT_FAILED');
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { Authorization: `Bearer ${config.payments.stripeSecret}` },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.payment_status !== 'paid') {
    throw new AppError('Payment was not successful', 402, 'PAYMENT_FAILED');
  }
  const claimed = body.client_reference_id || body.metadata?.reference;
  if (claimed !== reference) throw new AppError('Payment reference mismatch', 400, 'PAYMENT_FAILED');
  return { amount: body.amount_total, currency: (body.currency || '').toUpperCase(), channel: 'card', reference };
}

export function getPaymentProvider() {
  if (config.payments.mode === 'mock') {
    return {
      name: 'mock',
      async initializeCheckout({ reference }) {
        return { url: `${config.appUrl}/checkout/return?reference=${encodeURIComponent(reference)}&mock=1`, reference };
      },
      async verifyTransaction(reference, amount, currency) {
        return { amount: minorUnits(amount), currency, channel: 'mock', reference };
      },
      verifyWebhook() {
        return false;
      },
    };
  }

  if (config.payments.provider === 'stripe') {
    if (!config.payments.stripeSecret) {
      throw new AppError('Stripe is not configured', 503, 'PAYMENT_PROVIDER');
    }
    return {
      name: 'stripe',
      initializeCheckout: stripeInitialize,
      verifyTransaction: (reference, amount, currency, sessionId) => stripeVerify(reference, amount, currency, sessionId),
      verifyWebhook(rawBody, header) {
        return verifyStripeSignature(rawBody, header, config.payments.stripeWebhookSecret);
      },
    };
  }

  if (!config.payments.paystackSecret) {
    throw new AppError('Paystack is not configured', 503, 'PAYMENT_PROVIDER');
  }
  return {
    name: 'paystack',
    initializeCheckout: paystackInitialize,
    verifyTransaction: paystackVerify,
    verifyWebhook(rawBody, signature) {
      return verifyPaystackSignature(rawBody, signature, config.payments.paystackWebhookSecret);
    },
  };
}
