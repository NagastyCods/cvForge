/**
 * Cookie session middleware. Access JWT is read from the httpOnly cookie.
 * The user is loaded on each request so a deleted or suspended account
 * cannot keep using an old token.
 */
import { User } from '../models/User.js';
import { verifyAccessToken } from '../utils/tokens.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { syncPlan } from '../services/users.js';

export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.accessToken;
  if (!token) throw new AppError('Sign in to continue', 401, 'UNAUTHENTICATED');
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AppError('Your session has expired', 401, 'UNAUTHENTICATED');
  }
  const user = await User.findById(payload.sub);
  if (!user) throw new AppError('Sign in to continue', 401, 'UNAUTHENTICATED');
  if (user.suspended) throw new AppError('This account is suspended', 403, 'SUSPENDED');
  req.user = await syncPlan(user);
  next();
});

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') {
    next(new AppError('Admin access required', 403, 'FORBIDDEN'));
    return;
  }
  next();
}
