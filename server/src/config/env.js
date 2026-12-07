/**
 * Central environment config. Production refuses known-weak secrets
 * and mock payments so a misconfigured deploy cannot take real traffic.
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const isProd = process.env.NODE_ENV === 'production';

function required(name, fallback = '') {
  const value = process.env[name] || fallback;
  if (isProd && !value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

const WEAK = new Set(['', 'replace-with-a-long-random-access-secret', 'replace-with-a-long-random-refresh-secret', 'dev-only-change-me']);

const accessSecret = required('JWT_ACCESS_SECRET', 'dev-only-change-me-access-secret-not-for-prod');
const refreshSecret = required('JWT_REFRESH_SECRET', 'dev-only-change-me-refresh-secret-not-for-prod');

if (isProd && (WEAK.has(accessSecret) || WEAK.has(refreshSecret) || accessSecret.length < 24)) {
  throw new Error('Set strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET before running in production');
}

const paymentsMode = process.env.PAYMENTS_MODE || (process.env.PAYSTACK_SECRET_KEY || process.env.STRIPE_SECRET_KEY ? 'live' : 'mock');
if (isProd && !process.env.MONGODB_URI) {
  throw new Error('Missing MONGODB_URI. Add the Atlas connection string in the host’s variables and redeploy.');
}
if (isProd && paymentsMode === 'mock') {
  throw new Error('PAYMENTS_MODE=mock is not allowed in production. Set PAYMENTS_MODE=live and the Paystack keys, then redeploy. Do not set PORT; the host assigns it.');
}

const config = {
  isProd,
  port: Number(process.env.PORT) || 3000,
  appUrl: (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, ''),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cvforge',
  jwt: {
    accessSecret,
    refreshSecret,
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL || '7d',
  },
  cookies: {
    secure: process.env.COOKIE_SECURE === 'true' || isProd,
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'CVForge <no-reply@cvforge.local>',
  },
  ai: {
    provider: (process.env.AI_PROVIDER || 'openai').toLowerCase(),
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || (process.env.AI_PROVIDER === 'anthropic' ? 'claude-sonnet-4-5' : 'gpt-4o-mini'),
    baseUrl: process.env.AI_BASE_URL || '',
    limits: {
      free: Number(process.env.AI_LIMIT_FREE) || 5,
      single: Number(process.env.AI_LIMIT_SINGLE) || 25,
      monthly: Number(process.env.AI_LIMIT_MONTHLY) || 80,
      annual: Number(process.env.AI_LIMIT_ANNUAL) || 150,
    },
  },
  payments: {
    provider: (process.env.PAYMENT_PROVIDER || 'paystack').toLowerCase(),
    mode: paymentsMode,
    paystackSecret: process.env.PAYSTACK_SECRET_KEY || '',
    paystackPublic: process.env.PAYSTACK_PUBLIC_KEY || '',
    paystackWebhookSecret: process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY || '',
    stripeSecret: process.env.STRIPE_SECRET_KEY || '',
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  },
  puppeteerPath: process.env.PUPPETEER_EXECUTABLE_PATH || '',
  sentryDsn: process.env.SENTRY_DSN || '',
  analyticsEnabled: process.env.ANALYTICS_ENABLED !== 'false',
};

export default config;
