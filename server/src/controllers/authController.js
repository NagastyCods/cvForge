/**
 * Register, session cookies, email verification, and password reset.
 * Access and refresh tokens are httpOnly. The raw refresh token is never stored.
 */
import bcrypt from 'bcrypt';
import config from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  randomToken, sha256, signAccessToken, signRefreshToken, verifyRefreshToken, refreshExpiryDate,
} from '../utils/tokens.js';
import { sendAlreadyRegistered, sendPasswordReset, sendVerification } from '../services/email.js';
import { presentUser, devLink } from '../services/users.js';

function ttlMs(ttl, fallback) {
  const match = /^(\d+)([dhm])$/.exec(ttl || '');
  if (!match) return fallback;
  const n = Number(match[1]);
  if (match[2] === 'd') return n * 86400000;
  if (match[2] === 'h') return n * 3600000;
  return n * 60000;
}

function cookieBase() {
  return { httpOnly: true, sameSite: 'lax', secure: config.cookies.secure };
}

function setSession(res, user, refreshToken) {
  res.cookie('accessToken', signAccessToken(user), {
    ...cookieBase(),
    path: '/',
    maxAge: ttlMs(config.jwt.accessTtl, 15 * 60 * 1000),
  });
  res.cookie('refreshToken', refreshToken, {
    ...cookieBase(),
    path: '/api/v1/auth',
    maxAge: ttlMs(config.jwt.refreshTtl, 7 * 86400000),
  });
}

function clearSession(res) {
  res.clearCookie('accessToken', { path: '/' });
  res.clearCookie('refreshToken', { path: '/api/v1/auth' });
}

async function storeRefresh(user, tokenHash) {
  const tokens = (user.refreshTokens || []).filter((row) => row.expiresAt > new Date());
  tokens.push({ tokenHash, expiresAt: refreshExpiryDate() });
  user.refreshTokens = tokens.slice(-5);
  await user.save();
}

export const register = asyncHandler(async (req, res) => {
  const email = req.body.email.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    sendAlreadyRegistered(email).catch(() => {});
    res.status(200).json({
      success: true,
      data: { message: 'If that email can be used, we sent a verification link.' },
    });
    return;
  }
  const token = randomToken();
  const user = await User.create({
    name: req.body.name.trim(),
    email,
    passwordHash: await bcrypt.hash(req.body.password, 12),
    emailVerifyTokenHash: sha256(token),
    emailVerifyExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  sendVerification(user, token).catch(() => {});
  const devVerifyUrl = devLink(`/verify-email?token=${token}`);
  res.status(201).json({
    success: true,
    data: {
      message: devVerifyUrl
        ? 'Email is not set up yet. Open the confirmation link to activate this account.'
        : 'Check your email to verify your account.',
      devVerifyUrl,
    },
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    emailVerifyTokenHash: sha256(req.body.token),
    emailVerifyExpires: { $gt: new Date() },
  }).select('+emailVerifyTokenHash');
  if (!user) throw new AppError('This verification link is invalid or expired', 400, 'BAD_TOKEN');
  user.emailVerified = true;
  user.emailVerifyTokenHash = undefined;
  user.emailVerifyExpires = undefined;
  await user.save();
  res.json({ success: true, data: { message: 'Email verified. You can sign in.' } });
});

export const resendVerification = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+emailVerifyTokenHash');
  if (user && !user.emailVerified) {
    const token = randomToken();
    user.emailVerifyTokenHash = sha256(token);
    user.emailVerifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();
    sendVerification(user, token).catch(() => {});
  }
  res.json({
    success: true,
    data: {
      message: 'If an unverified account exists, we sent a new link.',
      devVerifyUrl: !config.isProd && user && !user.emailVerified ? undefined : undefined,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+passwordHash +refreshTokens');
  const ok = user && await bcrypt.compare(req.body.password, user.passwordHash);
  if (!ok) throw new AppError('Email or password is incorrect', 401, 'INVALID_CREDENTIALS');
  if (user.suspended) throw new AppError('This account is suspended', 403, 'SUSPENDED');
  if (!user.emailVerified) throw new AppError('Verify your email before signing in', 403, 'EMAIL_UNVERIFIED');
  const issued = signRefreshToken(user._id);
  await storeRefresh(user, issued.tokenHash);
  setSession(res, user, issued.token);
  res.json({ success: true, data: { user: presentUser(user) } });
});

export const refresh = asyncHandler(async (req, res) => {
  const raw = req.cookies?.refreshToken;
  if (!raw) throw new AppError('Sign in to continue', 401, 'UNAUTHENTICATED');
  let payload;
  try {
    payload = verifyRefreshToken(raw);
  } catch {
    clearSession(res);
    throw new AppError('Your session has expired', 401, 'UNAUTHENTICATED');
  }
  const user = await User.findById(payload.sub).select('+refreshTokens');
  const hash = sha256(raw);
  const known = user?.refreshTokens?.find((row) => row.tokenHash === hash && row.expiresAt > new Date());
  if (!user || user.suspended || !known) {
    clearSession(res);
    throw new AppError('Your session has expired', 401, 'UNAUTHENTICATED');
  }
  user.refreshTokens = user.refreshTokens.filter((row) => row.tokenHash !== hash);
  const issued = signRefreshToken(user._id);
  await storeRefresh(user, issued.tokenHash);
  setSession(res, user, issued.token);
  res.json({ success: true, data: { user: presentUser(user) } });
});

export const logout = asyncHandler(async (req, res) => {
  const raw = req.cookies?.refreshToken;
  if (raw) {
    try {
      const payload = verifyRefreshToken(raw);
      await User.updateOne({ _id: payload.sub }, { $pull: { refreshTokens: { tokenHash: sha256(raw) } } });
    } catch { /* already signed out */ }
  }
  clearSession(res);
  res.json({ success: true, data: { message: 'Signed out' } });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email.toLowerCase() });
  let devResetUrl;
  if (user) {
    const token = randomToken();
    user.passwordResetTokenHash = sha256(token);
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();
    sendPasswordReset(user, token).catch(() => {});
    devResetUrl = devLink(`/reset-password?token=${token}`);
  }
  res.json({
    success: true,
    data: { message: 'If an account exists, we sent a reset link.', devResetUrl },
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({
    passwordResetTokenHash: sha256(req.body.token),
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetTokenHash +refreshTokens');
  if (!user) throw new AppError('This reset link is invalid or expired', 400, 'BAD_TOKEN');
  user.passwordHash = await bcrypt.hash(req.body.password, 12);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  user.refreshTokens = [];
  await user.save();
  res.json({ success: true, data: { message: 'Password updated. Sign in with the new password.' } });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: presentUser(req.user) } });
});
