/**
 * Winston logger plus an optional Sentry hook.
 * If SENTRY_DSN is set and @sentry/node is installed, exceptions are forwarded.
 * Missing SDK never crashes the request.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import winston from 'winston';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logDir = path.resolve(__dirname, '../../../logs');

const fileTransports = [];
if (!process.env.VERCEL) {
  try {
    fs.mkdirSync(logDir, { recursive: true });
    fileTransports.push(
      new winston.transports.File({ filename: path.join(logDir, 'error.log'), level: 'error' }),
      new winston.transports.File({ filename: path.join(logDir, 'combined.log') }),
    );
  } catch {
    // A read-only filesystem (serverless) keeps console logging only.
  }
}

export const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json(),
  ),
  transports: fileTransports,
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
  }));
} else {
  logger.add(new winston.transports.Console({ format: winston.format.json() }));
}

let sentry = null;
async function getSentry() {
  if (sentry !== null) return sentry;
  if (!process.env.SENTRY_DSN) {
    sentry = false;
    return sentry;
  }
  try {
    const mod = await import('@sentry/node');
    mod.init({ dsn: process.env.SENTRY_DSN, tracesSampleRate: 0 });
    sentry = mod;
  } catch (err) {
    logger.warn(`Sentry DSN set but SDK unavailable (${err.message}). Logging locally only.`);
    sentry = false;
  }
  return sentry;
}

export function captureException(err, extra = {}) {
  logger.error(err.message || 'error', { stack: err.stack, ...extra });
  getSentry().then((client) => {
    if (client) client.captureException(err);
  }).catch(() => {});
}
