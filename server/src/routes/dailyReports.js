import { dayText } from '../utils/text.js';
import { Router } from 'express';
import { DailyReport, Task, User } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { logActivity, notify, notifyAdmins } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { assertCanSeeUser, isAdmin, scopedUsers, userScope } from '../utils/access.js';
import { dateKey, isDateKey } from '../utils/time.js';

const router = Router();
const populate = (q) =>
  q
    .populate({ path: 'user', select: 'name avatar employeeId designation department', populate: { path: 'department', select: 'name code color' } })
    .populate('timeEntries.task', 'title status')
    .populate('reviewedBy', 'name');

router.get('/', async (req, res) => {
  const { date, from, to, user, department } = req.query;
  const q = { ...(await userScope(req.user)) };
  if (user) {
    await assertCanSeeUser(req.user, user);
    q.user = user;
  }
  if (department && isAdmin(req.user)) q.department = department;
  if (isDateKey(date)) q.date = date;
  else if (isDateKey(from) || isDateKey(to)) q.date = { ...(isDateKey(from) && { $gte: from }), ...(isDateKey(to) && { $lte: to }) };
  res.json(await populate(DailyReport.find(q).sort({ date: -1, createdAt: -1 }).limit(500)));
});

router.get('/today', async (req, res) => {
  res.json(await populate(DailyReport.findOne({ user: req.user._id, date: dateKey() })));
});

// Submission status per employee for a date (admin / manager).
router.get('/status', allow('admin', 'manager'), async (req, res) => {
  const date = isDateKey(req.query.date) ? req.query.date : dateKey();
  const users = await scopedUsers(req.user, { department: req.query.department });
  const reports = await DailyReport.find({ date, user: { $in: users.map((u) => u._id) } }).select('user status createdAt').lean();
  const map = new Map(reports.map((r) => [String(r.user), r]));
  res.json({
    date,
    rows: users.map((u) => ({ user: { _id: u._id, name: u.name, avatar: u.avatar, designation: u.designation, department: u.department }, report: map.get(String(u._id)) || null })),
  });
});

const REPORT_FIELDS = ['completed', 'inProgress', 'pending', 'issues', 'tomorrow', 'timeEntries', 'attachments'];

// Create or update today's report (employees can only edit their own report on the same day).
router.post('/', async (req, res) => {
  const date = dateKey();
  const data = Object.fromEntries(REPORT_FIELDS.filter((k) => req.body[k] !== undefined).map((k) => [k, req.body[k]]));
  if (Array.isArray(data.timeEntries)) {
    data.timeEntries = data.timeEntries
      .filter((t) => t && (t.title || t.task) && Number(t.hours) > 0)
      .map((t) => ({ task: t.task || undefined, title: t.title, hours: Number(t.hours) }));
    const total = data.timeEntries.reduce((s, t) => s + t.hours, 0);
    if (total > 24) throw new ApiError(400, 'Total time spent cannot exceed 24 hours');
    // Fill in titles from tasks the employee picked.
    const taskIds = data.timeEntries.filter((t) => t.task && !t.title).map((t) => t.task);
    if (taskIds.length) {
      const tasks = await Task.find({ _id: { $in: taskIds }, assignee: req.user._id }).select('title');
      const tmap = Object.fromEntries(tasks.map((t) => [String(t._id), t.title]));
      data.timeEntries.forEach((t) => { if (!t.title) t.title = tmap[String(t.task)] || 'Task'; });
    }
  }
  let report = await DailyReport.findOne({ user: req.user._id, date });
  const isNew = !report;
  if (report?.status === 'reviewed') throw new ApiError(400, 'This report has already been reviewed and is locked');
  if (!report) report = new DailyReport({ user: req.user._id, date, department: req.user.department?._id });
  Object.assign(report, data);
  await report.save();
  logActivity(req, isNew ? 'create' : 'update', 'daily-report', report._id, `${req.user.name} ${isNew ? 'submitted' : 'updated'} the daily report for ${dayText(date)}`);
  emitChange('daily-reports', 'dashboard');
  res.status(isNew ? 201 : 200).json(await populate(DailyReport.findById(report._id)));
});

router.put('/:id/review', allow('admin', 'manager'), async (req, res) => {
  const report = await DailyReport.findById(req.params.id);
  if (!report) throw new ApiError(404, 'Report not found');
  await assertCanSeeUser(req.user, report.user);
  report.status = 'reviewed';
  report.reviewedBy = req.user._id;
  report.reviewComment = req.body.comment || '';
  report.reviewedAt = new Date();
  await report.save();
  logActivity(req, 'review', 'daily-report', report._id, `Reviewed daily report for ${dayText(report.date)}`);
  notify(report.user, { type: 'report', title: 'Daily report reviewed', message: `${req.user.name} reviewed your report for ${dayText(report.date)}${report.reviewComment ? `: ${report.reviewComment}` : ''}`, link: '/daily-reports' });
  const person = await User.findById(report.user).select('name');
  notifyAdmins({ by: [req.user._id, report.user], type: 'report', title: 'Daily report reviewed', message: `${req.user.name} reviewed ${person?.name || 'an employee'}'s report for ${dayText(report.date)}`, link: '/daily-reports' });
  emitChange('daily-reports');
  res.json(await populate(DailyReport.findById(report._id)));
});

export default router;
