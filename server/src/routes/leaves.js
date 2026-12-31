import { periodText } from '../utils/text.js';
import { Router } from 'express';
import { Leave, User } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { adminIds, logActivity, notify, notifyAdmins } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { assertCanSeeUser, isAdmin, userScope } from '../utils/access.js';

const router = Router();
const populate = (q) => q.populate('user', 'name avatar employeeId designation').populate('reviewedBy', 'name');

router.get('/', async (req, res) => {
  const q = { ...(await userScope(req.user)) };
  if (req.query.status) q.status = req.query.status;
  if (req.query.user) {
    await assertCanSeeUser(req.user, req.query.user);
    q.user = req.query.user;
  }
  res.json(await populate(Leave.find(q).sort({ createdAt: -1 }).limit(500)));
});

router.post('/', async (req, res) => {
  const { type, from, to, reason } = req.body;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '')) throw new ApiError(400, 'Choose valid from and to dates');
  if (to < from) throw new ApiError(400, 'Leave end date must be on or after the start date');
  const overlap = await Leave.exists({ user: req.user._id, status: { $in: ['pending', 'approved'] }, from: { $lte: to }, to: { $gte: from } });
  if (overlap) throw new ApiError(400, 'You already have a leave request covering these dates');
  const leave = await Leave.create({ user: req.user._id, department: req.user.department?._id, type, from, to, reason });
  logActivity(req, 'create', 'leave', leave._id, `${req.user.name} requested ${type || 'casual'} leave ${periodText(from, to)}`);
  const managers = await User.find({ role: 'manager', department: req.user.department?._id, status: 'active' }).distinct('_id');
  notify([...(await adminIds()), ...managers].filter((id) => String(id) !== String(req.user._id)), {
    by: req.user._id,
    type: 'leave', title: 'New leave request', message: `${req.user.name}: ${periodText(from, to)} (${type || 'casual'})`, link: '/leaves',
  });
  emitChange('leaves', 'calendar');
  res.status(201).json(await populate(Leave.findById(leave._id)));
});

router.put('/:id/review', allow('admin', 'manager'), async (req, res) => {
  const { status, reviewNote } = req.body;
  if (!['approved', 'rejected'].includes(status)) throw new ApiError(400, 'Status must be approved or rejected');
  const leave = await Leave.findById(req.params.id);
  if (!leave) throw new ApiError(404, 'Leave request not found');
  if (!isAdmin(req.user)) {
    await assertCanSeeUser(req.user, leave.user);
    if (String(leave.user) === String(req.user._id)) throw new ApiError(403, 'You cannot approve your own leave');
  }
  Object.assign(leave, { status, reviewNote, reviewedBy: req.user._id, reviewedAt: new Date() });
  await leave.save();
  logActivity(req, 'review', 'leave', leave._id, `${status === 'approved' ? 'Approved' : 'Rejected'} leave ${periodText(leave.from, leave.to)}`);
  notify(leave.user, { type: 'leave', title: `Leave ${status}`, message: `Your leave ${periodText(leave.from, leave.to)} was ${status} by ${req.user.name}${reviewNote ? `: ${reviewNote}` : ''}`, link: '/leaves' });
  const person = await User.findById(leave.user).select('name');
  notifyAdmins({ by: [req.user._id, leave.user], type: 'leave', title: `Leave ${status}`, message: `${person?.name || 'Employee'}'s leave ${periodText(leave.from, leave.to)} was ${status} by ${req.user.name}`, link: '/leaves' });
  emitChange('leaves', 'calendar', 'attendance');
  res.json(await populate(Leave.findById(leave._id)));
});

router.delete('/:id', async (req, res) => {
  const leave = await Leave.findById(req.params.id);
  if (!leave) throw new ApiError(404, 'Leave request not found');
  const own = String(leave.user) === String(req.user._id);
  if (!isAdmin(req.user) && !(own && leave.status === 'pending')) throw new ApiError(403, 'Only pending requests can be cancelled');
  leave.status = 'cancelled';
  await leave.save();
  logActivity(req, 'cancel', 'leave', leave._id, `Cancelled leave ${periodText(leave.from, leave.to)}`);
  emitChange('leaves', 'calendar', 'attendance');
  res.json({ message: 'Leave cancelled' });
});

export default router;
