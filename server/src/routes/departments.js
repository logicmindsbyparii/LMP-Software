import { Router } from 'express';
import { Department, User } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { logActivity } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';

const router = Router();

router.get('/', async (_req, res) => {
  const [depts, counts] = await Promise.all([
    Department.find().populate('head', 'name avatar designation').sort({ name: 1 }),
    User.aggregate([{ $match: { status: { $ne: 'terminated' } } }, { $group: { _id: '$department', count: { $sum: 1 } } }]),
  ]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
  res.json(depts.map((d) => ({ ...d.toJSON(), memberCount: map[String(d._id)] || 0 })));
});

router.post('/', allow('admin'), async (req, res) => {
  const { name, code, description, head, color } = req.body;
  const dept = await Department.create({ name, code, description, head: head || undefined, color });
  logActivity(req, 'create', 'department', dept._id, `Created department ${dept.name}`);
  emitChange('departments');
  res.status(201).json(dept);
});

router.put('/:id', allow('admin'), async (req, res) => {
  const { name, code, description, head, color } = req.body;
  const dept = await Department.findByIdAndUpdate(req.params.id, { name, code, description, head: head || null, color }, { new: true, runValidators: true });
  if (!dept) throw new ApiError(404, 'Department not found');
  logActivity(req, 'update', 'department', dept._id, `Updated department ${dept.name}`);
  emitChange('departments');
  res.json(dept);
});

router.delete('/:id', allow('admin'), async (req, res) => {
  const members = await User.countDocuments({ department: req.params.id });
  if (members) throw new ApiError(400, `Move the ${members} member(s) of this department first`);
  const dept = await Department.findByIdAndDelete(req.params.id);
  if (!dept) throw new ApiError(404, 'Department not found');
  logActivity(req, 'delete', 'department', dept._id, `Deleted department ${dept.name}`);
  emitChange('departments');
  res.json({ message: 'Department deleted' });
});

export default router;
