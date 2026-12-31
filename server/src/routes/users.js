import crypto from 'crypto';
import { Router } from 'express';
import { User, Task, ROLES } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { logActivity } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { assertCanSeeUser, deptId, isManager } from '../utils/access.js';

const router = Router();
const EDITABLE = ['employeeId', 'name', 'email', 'role', 'canAssign', 'canSetTimes', 'adminAlerts', 'department', 'designation', 'phone', 'avatar', 'joiningDate', 'schedule', 'weeklyOff', 'status'];

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
const clean = (body) => {
  const data = pick(body, EDITABLE);
  if (data.department === '') data.department = null;
  if (data.role && !ROLES.includes(data.role)) throw new ApiError(400, 'Invalid role');
  return data;
};

/** Public directory: names only – usable by everyone for pickers & mentions. */
router.get('/directory', async (_req, res) => {
  const users = await User.find({ status: { $ne: 'terminated' } })
    .select('name employeeId avatar designation department role status')
    .populate('department', 'name code color')
    .sort({ name: 1 });
  res.json(users);
});

router.get('/', allow('admin', 'manager'), async (req, res) => {
  const { q, department, status, role } = req.query;
  const filter = {};
  if (isManager(req.user)) filter.department = deptId(req.user);
  else if (department) filter.department = department;
  if (status) filter.status = status;
  if (role) filter.role = role;
  if (q) {
    const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { employeeId: rx }, { designation: rx }];
  }
  const users = await User.find(filter).populate('department', 'name code color').sort({ name: 1 });
  const open = await Task.aggregate([
    { $match: { status: { $nin: ['Completed'] }, assignee: { $in: users.map((u) => u._id) } } },
    { $group: { _id: '$assignee', count: { $sum: 1 } } },
  ]);
  const openMap = Object.fromEntries(open.map((o) => [String(o._id), o.count]));
  res.json(users.map((u) => ({ ...u.toJSON(), openTasks: openMap[String(u._id)] || 0 })));
});

router.put('/me', async (req, res) => {
  const data = pick(req.body, ['phone', 'avatar']);
  const user = await User.findByIdAndUpdate(req.user._id, data, { new: true, runValidators: true }).populate('department', 'name code color');
  logActivity(req, 'update', 'user', user._id, `${user.name} updated their profile`);
  emitChange('users');
  res.json(user);
});

router.get('/:id', async (req, res) => {
  await assertCanSeeUser(req.user, req.params.id);
  const user = await User.findById(req.params.id).populate('department', 'name code color');
  if (!user) throw new ApiError(404, 'Employee not found');
  res.json(user);
});

router.post('/', allow('admin'), async (req, res) => {
  const data = clean(req.body);
  if (!req.body.password || req.body.password.length < 8) throw new ApiError(400, 'Initial password must be at least 8 characters');
  const user = await User.create({ ...data, password: req.body.password });
  await user.populate('department', 'name code color');
  logActivity(req, 'create', 'user', user._id, `Added employee ${user.name} (${user.employeeId})`);
  emitChange('users');
  res.status(201).json(user);
});

router.put('/:id', allow('admin'), async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'Employee not found');
  const data = clean(req.body);
  if (String(user._id) === String(req.user._id) && data.role && data.role !== 'admin') throw new ApiError(400, 'You cannot remove your own admin role');
  const before = pick(user.toObject(), Object.keys(data));
  Object.assign(user, data);
  await user.save();
  await user.populate('department', 'name code color');
  const changed = Object.keys(data).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(user.toObject()[k]));
  logActivity(req, 'update', 'user', user._id, `Updated ${user.name}: ${changed.join(', ') || 'no changes'}`, { before });
  emitChange('users', 'attendance');
  res.json(user);
});

/** New simple password for every employee at once: Name@ and random digits. They are shown to the admin once and stored only as hashes. */
router.post('/reset-all-passwords', allow('admin'), async (req, res) => {
  const users = await User.find({ role: { $ne: 'admin' }, status: { $ne: 'terminated' } }).sort({ name: 1 });
  const out = [];
  for (const u of users) {
    const first = u.name.split(/\s+/)[0].replace(/[^A-Za-z]/g, '') || 'User';
    const digits = Math.max(5, 7 - first.length);
    u.password = `${first}@${Array.from({ length: digits }, () => crypto.randomInt(2, 10)).join('')}`;
    const { password } = u;
    await u.save({ validateModifiedOnly: true });
    out.push({ _id: u._id, name: u.name, email: u.email, employeeId: u.employeeId, password });
  }
  logActivity(req, 'update', 'user', null, `Set new passwords for ${out.length} employees`);
  res.set('Cache-Control', 'no-store').json(out);
});

router.post('/:id/reset-password', allow('admin'), async (req, res) => {
  const { password } = req.body;
  if (!password || password.length < 8) throw new ApiError(400, 'Password must be at least 8 characters');
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'Employee not found');
  user.password = password;
  await user.save();
  logActivity(req, 'update', 'user', user._id, `Reset password for ${user.name}`);
  res.json({ message: 'Password reset' });
});

router.delete('/:id', allow('admin'), async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) throw new ApiError(400, 'You cannot delete your own account');
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'Employee not found');
  const open = await Task.countDocuments({ assignee: user._id, status: { $ne: 'Completed' } });
  if (open) throw new ApiError(400, `${user.name} still has ${open} open task(s). Reassign them first, or set the employee to Inactive.`);
  await user.deleteOne();
  logActivity(req, 'delete', 'user', user._id, `Deleted employee ${user.name} (${user.employeeId})`);
  emitChange('users');
  res.json({ message: 'Employee deleted' });
});

export default router;
