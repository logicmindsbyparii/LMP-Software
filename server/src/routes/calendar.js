import { dayText } from '../utils/text.js';
import mongoose from 'mongoose';
import { Router } from 'express';
import { Event, Task, Project, Leave, User, Attendance } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { logActivity, notify } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { assertCanSeeUser, deptId, isAdmin, isManager, userScope } from '../utils/access.js';
import { taskScope } from './tasks.js';
import { projectScope } from './projects.js';
import { buildAttendance } from '../utils/attendance.js';
import { dateKey, endOfDay, isDateKey, startOfDay } from '../utils/time.js';

const router = Router();

function eventScope(user) {
  if (isAdmin(user)) return {};
  return { $or: [{ audience: 'all' }, ...(deptId(user) ? [{ audience: 'department', departments: deptId(user) }] : []), { attendees: user._id }, { createdBy: user._id }] };
}

/** Everything that belongs on the calendar for the range, as uniform items. */
router.get('/', async (req, res) => {
  const start = isDateKey(req.query.start) ? req.query.start : dateKey();
  const end = isDateKey(req.query.end) ? req.query.end : start;
  const s = startOfDay(start);
  const e = endOfDay(end);
  const items = [];

  const [events, tasks, projects, leaves] = await Promise.all([
    Event.find({ start: { $lte: e }, end: { $gte: s }, ...eventScope(req.user) }).populate('attendees', 'name').populate('createdBy', 'name').lean(),
    Task.find({ deadline: { $gte: s, $lte: e }, ...(await taskScope(req.user)) }).populate('assignee', 'name').select('title deadline status priority assignee').lean(),
    Project.find({ deadline: { $gte: s, $lte: e }, ...projectScope(req.user) }).select('name deadline status client').lean(),
    Leave.find({ status: 'approved', from: { $lte: end }, to: { $gte: start }, ...(isAdmin(req.user) || isManager(req.user) ? await userScope(req.user) : {}) }).populate('user', 'name').lean(),
  ]);

  for (const ev of events) items.push({ id: `event-${ev._id}`, kind: 'event', type: ev.type, title: ev.title, start: ev.start, end: ev.end, allDay: ev.allDay, data: ev });
  for (const t of tasks) items.push({ id: `task-${t._id}`, kind: 'task-deadline', type: 'task-deadline', title: `Task due: ${t.title}`, start: t.deadline, end: t.deadline, allDay: true, data: t });
  for (const p of projects) items.push({ id: `project-${p._id}`, kind: 'project-deadline', type: 'project-deadline', title: `Project deadline: ${p.name}`, start: p.deadline, end: p.deadline, allDay: true, data: p });
  for (const l of leaves) {
    // Everyone sees who is on leave (dates only); details stay private.
    items.push({ id: `leave-${l._id}`, kind: 'leave', type: 'leave', title: `${l.user?.name || 'Employee'} on leave`, start: startOfDay(l.from), end: endOfDay(l.to), allDay: true, data: { _id: l._id, user: l.user, from: l.from, to: l.to, type: isAdmin(req.user) || isManager(req.user) || String(l.user?._id) === String(req.user._id) ? l.type : undefined } });
  }

  // Attendance layer: own status for employees (or a chosen employee), daily totals for admins/managers.
  const forUser = req.query.user || (!isAdmin(req.user) && !isManager(req.user) ? req.user._id : null);
  if (forUser) {
    await assertCanSeeUser(req.user, forUser);
    const u = await User.findById(forUser).lean();
    if (u) {
      const map = await buildAttendance([u], start, end > dateKey() ? dateKey() : end);
      for (const d of map.get(String(u._id))?.days || []) {
        if (d.status && !['pending'].includes(d.status)) items.push({ id: `att-${d.date}`, kind: 'attendance', type: `att-${d.status}`, title: d.status.replace('-', ' '), start: startOfDay(d.date), end: startOfDay(d.date), allDay: true, data: { status: d.status, record: d.record } });
      }
    }
  } else {
    const scope = await userScope(req.user);
    const counts = await Attendance.aggregate([
      { $match: { date: { $gte: start, $lte: end }, ...(scope.user ? { user: { $in: scope.user.$in.map((id) => new mongoose.Types.ObjectId(String(id))) } } : {}) } },
      { $group: { _id: '$date', present: { $sum: { $cond: [{ $in: ['$status', ['present', 'late', 'half-day']] }, 1, 0] } }, late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } } } },
    ]);
    for (const c of counts) items.push({ id: `attsum-${c._id}`, kind: 'attendance', type: 'att-summary', title: `${c.present} present${c.late ? ` · ${c.late} late` : ''}`, start: startOfDay(c._id), end: startOfDay(c._id), allDay: true, data: c });
  }

  res.json(items);
});

/* -------------------------------- Events -------------------------------- */
const FIELDS = ['title', 'description', 'type', 'start', 'end', 'allDay', 'location', 'audience', 'departments', 'attendees'];
const pick = (b) => Object.fromEntries(FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));

async function audienceIds(ev) {
  if (ev.audience === 'users') return ev.attendees;
  const q = { status: 'active' };
  if (ev.audience === 'department') q.department = { $in: ev.departments };
  return User.find(q).distinct('_id');
}

router.post('/events', allow('admin', 'manager'), async (req, res) => {
  const data = pick(req.body);
  if (isManager(req.user) && data.type === 'holiday') throw new ApiError(403, 'Only admins can declare company holidays');
  if (isManager(req.user) && (data.audience === 'all' || (data.audience === 'department' && !data.departments?.length))) {
    data.audience = 'department';
    data.departments = [deptId(req.user)];
  }
  const ev = await Event.create({ ...data, createdBy: req.user._id });
  logActivity(req, 'create', 'event', ev._id, `Created ${ev.type} "${ev.title}" on ${dateKey(ev.start)}`);
  const ids = (await audienceIds(ev)).filter((id) => String(id) !== String(req.user._id));
  notify(ids, { team: true, by: req.user._id, type: ev.type === 'holiday' ? 'announcement' : 'event', title: ev.type === 'holiday' ? 'Holiday declared' : 'New calendar event', message: `${ev.title} · ${dayText(ev.start)}`, link: '/calendar' });
  emitChange('calendar', 'attendance');
  res.status(201).json(ev);
});

async function loadEditable(req) {
  const ev = await Event.findById(req.params.id);
  if (!ev) throw new ApiError(404, 'Event not found');
  if (!isAdmin(req.user) && String(ev.createdBy) !== String(req.user._id)) throw new ApiError(403, 'You can only change events you created');
  return ev;
}

router.put('/events/:id', allow('admin', 'manager'), async (req, res) => {
  const ev = await loadEditable(req);
  const data = pick(req.body);
  if (isManager(req.user) && data.type === 'holiday') throw new ApiError(403, 'Only admins can declare company holidays');
  Object.assign(ev, data);
  await ev.save();
  logActivity(req, 'update', 'event', ev._id, `Updated event "${ev.title}"`);
  emitChange('calendar', 'attendance');
  res.json(ev);
});

router.delete('/events/:id', allow('admin', 'manager'), async (req, res) => {
  const ev = await loadEditable(req);
  await ev.deleteOne();
  logActivity(req, 'delete', 'event', ev._id, `Deleted event "${ev.title}"`);
  emitChange('calendar', 'attendance');
  res.json({ message: 'Event deleted' });
});

export default router;
