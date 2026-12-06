/**
 * Token helpers. Refresh tokens are JWTs whose sha256 is stored, so a
 * logout can revoke one device without trusting the client.
 */
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import config from '../config/env.js';

export function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function signAccessToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, type: 'access' },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessTtl },
  );
}

export function signRefreshToken(userId) {
  const token = jwt.sign(
    { sub: String(userId), type: 'refresh', jti: randomToken(16) },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshTtl },
  );
  return { token, tokenHash: sha256(token) };
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, config.jwt.accessSecret);
  if (payload.type !== 'access') throw new Error('Wrong token type');
  return payload;
}

export function verifyRefreshToken(token) {
  const payload = jwt.verify(token, config.jwt.refreshSecret);
  if (payload.type !== 'refresh') throw new Error('Wrong token type');
  return payload;
}

/** Refresh tokens live for 7 days unless JWT_REFRESH_TTL overrides it. */
export function refreshExpiryDate() {
  const ttl = config.jwt.refreshTtl;
  const match = /^(\d+)([dhm])$/.exec(ttl);
  const date = new Date();
  if (!match) {
    date.setDate(date.getDate() + 7);
    return date;
  }
  const n = Number(match[1]);
  if (match[2] === 'd') date.setDate(date.getDate() + n);
  else if (match[2] === 'h') date.setHours(date.getHours() + n);
  else date.setMinutes(date.getMinutes() + n);
  return date;
}
