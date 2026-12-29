import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { protect, signToken } from '../middleware/auth.js';
import { logActivity } from '../utils/activity.js';

const router = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many sign-in attempts. Try again in a few minutes.' } });

router.post('/login', loginLimiter, async (req, res) => {
  const identifier = String(req.body.identifier || '').trim();
  const password = String(req.body.password || '');
  if (!identifier || !password) throw new ApiError(400, 'Enter your email / employee ID and password');
  const user = await User.findOne({ $or: [{ email: identifier.toLowerCase() }, { employeeId: identifier.toUpperCase() }] })
    .select('+password')
    .populate('department', 'name code color');
  if (!user || !(await user.comparePassword(password))) throw new ApiError(401, 'Invalid credentials');
  if (['inactive', 'terminated'].includes(user.status)) throw new ApiError(403, 'Your account is not active. Contact the administrator.');
  user.lastLogin = new Date();
  await user.save();
  req.user = user;
  logActivity(req, 'login', 'auth', user._id, `${user.name} signed in`);
  res.json({ token: signToken(user), user });
});

router.get('/me', protect, (req, res) => res.json({ user: req.user }));

router.post('/change-password', protect, async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) throw new ApiError(400, 'New password must be at least 8 characters');
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword || ''))) throw new ApiError(400, 'Current password is incorrect');
  user.password = newPassword;
  await user.save();
  logActivity(req, 'update', 'auth', user._id, `${user.name} changed their password`);
  res.json({ message: 'Password updated' });
});

export default router;
