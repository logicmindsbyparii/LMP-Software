import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { protect, signToken } from '../middleware/auth.js';
import { logActivity, notifyAdmins } from '../utils/activity.js';
import { afterLogin, beforeLogin, beforePasswordChange } from '../utils/loginGuard.js';

const router = Router();
// Compared against when there is no such user, so the answer takes equally long and does not tell which accounts exist.
const NO_USER = bcrypt.hashSync('no such user', 12);

router.post('/login', async (req, res) => {
  const identifier = String(req.body?.identifier || '').trim().slice(0, 200);
  const password = String(req.body?.password || '').slice(0, 200);
  if (!identifier || !password) throw new ApiError(400, 'Enter your email / employee ID and password');
  const user = await User.findOne({ $or: [{ email: identifier.toLowerCase() }, { employeeId: identifier.toUpperCase() }] })
    .select('+password')
    .populate('department', 'name code color');
  const account = user ? user._id : identifier.toLowerCase();
  await beforeLogin(req.ip, account, {
    onLocked: () => user && notifyAdmins({ type: 'attendance', title: 'Security: wrong passwords', message: `Many wrong passwords were tried on ${user.name}'s account. Further attempts are blocked for now.`, link: '/activity' }),
  });
  const right = await bcrypt.compare(password, user?.password || NO_USER);
  if (!user || !right) throw new ApiError(401, 'Invalid credentials');
  if (['inactive', 'terminated'].includes(user.status)) throw new ApiError(403, 'Your account is not active. Contact the administrator.');
  await afterLogin(req.ip, account);
  await User.updateOne({ _id: user._id }, { lastLogin: new Date() });
  req.user = user;
  logActivity(req, 'login', 'auth', user._id, `${user.name} signed in`);
  res.json({ token: signToken(user), user });
});

router.get('/me', protect, (req, res) => res.json({ user: req.user }));

router.post('/change-password', protect, async (req, res) => {
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 8) throw new ApiError(400, 'New password must be at least 8 characters');
  await beforePasswordChange(req.user._id);
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) throw new ApiError(400, 'Current password is incorrect');
  user.password = newPassword;
  await user.save();
  logActivity(req, 'update', 'auth', user._id, `${user.name} changed their password`);
  // Every other device is signed out; this one gets a new session.
  res.json({ message: 'Password updated', token: signToken(user) });
});

export default router;
