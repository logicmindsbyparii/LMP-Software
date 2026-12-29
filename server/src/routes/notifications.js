import { Router } from 'express';
import { Notification, Announcement, User, ActivityLog } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { logActivity, notify } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { deptId, isManager } from '../utils/access.js';

/* ----------------------------- Notifications ---------------------------- */
export const notifications = Router();

notifications.get('/', async (req, res) => {
  const filter = { user: req.user._id, ...(req.query.unread === 'true' && { read: false }) };
  const [items, unread] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(Math.min(Number(req.query.limit) || 50, 200)),
    Notification.countDocuments({ user: req.user._id, read: false }),
  ]);
  res.json({ items, unread });
});

notifications.put('/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ message: 'All marked as read' });
});

notifications.put('/:id/read', async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { new: true });
  if (!n) throw new ApiError(404, 'Notification not found');
  res.json(n);
});

notifications.delete('/:id', async (req, res) => {
  await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ message: 'Deleted' });
});

/* ----------------------------- Announcements ---------------------------- */
export const announcements = Router();

announcements.get('/', async (_req, res) => {
  res.json(await Announcement.find().populate('createdBy', 'name avatar').sort({ pinned: -1, createdAt: -1 }).limit(50));
});

announcements.post('/', allow('admin'), async (req, res) => {
  const a = await Announcement.create({ title: req.body.title, body: req.body.body, pinned: !!req.body.pinned, createdBy: req.user._id });
  logActivity(req, 'create', 'announcement', a._id, `Posted announcement "${a.title}"`);
  const ids = (await User.find({ status: 'active' }).distinct('_id')).filter((id) => String(id) !== String(req.user._id));
  notify(ids, { type: 'announcement', title: `Announcement: ${a.title}`, message: (a.body || '').slice(0, 160), link: '/' });
  emitChange('announcements');
  res.status(201).json(await a.populate('createdBy', 'name avatar'));
});

announcements.delete('/:id', allow('admin'), async (req, res) => {
  const a = await Announcement.findByIdAndDelete(req.params.id);
  if (!a) throw new ApiError(404, 'Announcement not found');
  logActivity(req, 'delete', 'announcement', a._id, `Deleted announcement "${a.title}"`);
  emitChange('announcements');
  res.json({ message: 'Deleted' });
});

/* ------------------------------ Activity log ---------------------------- */
export const activity = Router();

activity.get('/', allow('admin', 'manager'), async (req, res) => {
  const { entity, user, action, page = 1, limit = 50 } = req.query;
  const q = {};
  if (isManager(req.user)) q.department = deptId(req.user);
  if (entity) q.entity = entity;
  if (action) q.action = action;
  if (user) q.user = user;
  const lim = Math.min(Number(limit) || 50, 200);
  const [items, total] = await Promise.all([
    ActivityLog.find(q).populate('user', 'name avatar').sort({ createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim),
    ActivityLog.countDocuments(q),
  ]);
  res.json({ items, total, page: Number(page), pages: Math.ceil(total / lim) });
});
