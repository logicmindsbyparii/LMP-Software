import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/index.js';
import { ApiError } from './error.js';

// Sessions from before all passwords were replaced (30 Dec 2026, 12:50 PM) no longer count.
const SESSIONS_FROM = Date.parse('2026-12-30T12:50:00+05:30') / 1000;

export const signToken = (user) => jwt.sign({ id: user._id.toString(), role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpires });

export async function userFromToken(token) {
  const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  if (!(payload.iat >= SESSIONS_FROM)) return null;
  const user = await User.findById(payload.id).populate('department', 'name code color');
  if (!user || ['inactive', 'terminated'].includes(user.status)) return null;
  // A new password signs out every session that was opened with the old one.
  if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) return null;
  return user;
}

export async function protect(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new ApiError(401, 'Please sign in to continue');
  const user = await userFromToken(token);
  if (!user) throw new ApiError(401, 'Your session has ended. Please sign in again.');
  req.user = user;
  next();
}

export const allow = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw new ApiError(403, 'You do not have permission for this action');
  next();
};
