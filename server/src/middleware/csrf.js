/**
 * Double-submit CSRF cookie. The cookie is not httpOnly so the browser
 * script can echo it in X-CSRF-Token. A third-party site cannot read it,
 * so a cross-site POST cannot set a matching header.
 * Safe methods and the payment webhook are exempt.
 */
import crypto from 'crypto';
import config from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const COOKIE = 'csrfToken';

function cookieOptions() {
  return {
    httpOnly: false,
    sameSite: 'lax',
    secure: config.cookies.secure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function issueCsrf(_req, res) {
  const token = crypto.randomBytes(32).toString('hex');
  res.cookie(COOKIE, token, cookieOptions());
  res.json({ success: true, data: { csrfToken: token } });
}

export function requireCsrf(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path.startsWith('/api/v1/payments/webhook')) return next();

  const cookie = req.cookies?.[COOKIE] || '';
  const header = req.get('x-csrf-token') || '';
  const left = Buffer.from(cookie);
  const right = Buffer.from(header);
  const ok = left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
  if (!ok) {
    next(new AppError('Invalid CSRF token. Refresh the page and try again.', 403, 'CSRF'));
    return;
  }
  next();
}
