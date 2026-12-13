/**
 * Rate limits. Auth and AI routes are tighter than the general API.
 */
import rateLimit from 'express-rate-limit';

function limiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { message, code: 'RATE_LIMIT' } },
  });
}

export const apiLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: 'Too many requests. Try again in a few minutes.',
});

export const authLimiter = limiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts. Try again later.',
});

export const feedbackLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: 'Too many feedback submissions. Try again later.',
});

export const aiLimiter = limiter({
  windowMs: 60 * 60 * 1000,
  max: 40,
  message: 'Too many AI requests this hour.',
});
