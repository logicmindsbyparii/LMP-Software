import { Router } from 'express';
import { Attendance, Task, Project, DailyReport, ActivityLog, Department, Leave, Announcement, Event, MarketingClient, User } from '../models/index.js';
import { allow } from '../middleware/auth.js';
import { scopedUsers, isAdmin, isManager, deptId } from '../utils/access.js';
import { buildAttendance, holidayKeys, liveState, liveWorkedMinutes } from '../utils/attendance.js';
import { addDays, currentMonth, dateKey, dayOfWeek, isMonth, minutesOfDay, monthRange, toMinutes } from '../utils/time.js';
import { taskScope } from './tasks.js';
import { projectScope, withStats } from './projects.js';
import { dayShifts, shiftOn } from '../utils/dayShift.js';
import { clientStats } from './marketing.js';
import { env } from '../config/env.js';

const router = Router();
const OPEN = { $nin: ['Completed'] };

async function liveBoard(users) {
  const date = dateKey();
  const ids = users.map((u) => u._id);
  const [records, leaves, holidays, shifts] = await Promise.all([
    Attendance.find({ user: { $in: ids }, date }).lean(),
    Leave.find({ user: { $in: ids }, status: 'approved', from: { $lte: date }, to: { $gte: date } }).lean(),
    holidayKeys(date, date),
    dayShifts(ids, date),
  ]);
  const recMap = new Map(records.map((r) => [String(r.user), r]));
  const now = new Date();
  return users.map((u) => {
    const rec = recMap.get(String(u._id)) || null;
    const schedule = shifts.get(String(u._id)) || u.schedule;
    const onLeave = leaves.some((l) => String(l.user) === String(u._id));
    const weeklyOff = (u.weeklyOff || []).includes(dayOfWeek(date));
    let state = liveState(rec, { onLeave, weeklyOff, holiday: holidays.has(date) });
    if (state === 'not-checked-in' && minutesOfDay(now) > toMinutes(schedule?.start) + env.lateGraceMinutes) state = 'absent';
    return {
      user: { _id: u._id, name: u.name, avatar: u.avatar, designation: u.designation, department: u.department },
      schedule,
      record: rec,
      state,
      workedMinutes: liveWorkedMinutes(rec, now),
    };
  });
}

/* ------------------------- Admin / manager overview ---------------------- */
router.get('/overview', allow('admin', 'manager'), async (req, res) => {
  const users = await scopedUsers(req.user);
  const userIds = users.map((u) => u._id);
  const tScope = await taskScope(req.user);
  const now = new Date();
  const today = dateKey();
  const in14 = new Date(Date.now() + 14 * 864e5);

  const [live, taskCounts, overdue, activeProjects, taskUpdates, deadlinesT, deadlinesP, activity, deptLoad, reportsToday, weekRecords, pendingLeaves] = await Promise.all([
    liveBoard(users),
    Task.aggregate([{ $match: await matchable(tScope) }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Task.countDocuments({ ...tScope, status: OPEN, deadline: { $lt: now } }),
    Project.find({ status: 'Active', ...projectScope(req.user) }).populate('members', 'name avatar').populate('departments', 'name color').sort({ deadline: 1 }),
    Task.find({ ...tScope, updatedAt: { $gte: new Date(`${today}T00:00:00`) } }).populate('assignee', 'name avatar').populate('project', 'name').sort({ updatedAt: -1 }).limit(12),
    Task.find({ ...tScope, status: OPEN, deadline: { $gte: new Date(`${today}T00:00:00`), $lte: in14 } }).populate('assignee', 'name avatar').populate('project', 'name').sort({ deadline: 1 }).limit(15),
    Project.find({ ...projectScope(req.user), status: { $nin: ['Completed'] }, deadline: { $gte: new Date(`${today}T00:00:00`), $lte: in14 } }).select('name deadline client status').sort({ deadline: 1 }),
    ActivityLog.find(isManager(req.user) ? { department: deptId(req.user) } : {}).populate('user', 'name avatar').sort({ createdAt: -1 }).limit(15),
    Task.aggregate([
      { $match: { ...(await matchable(tScope)), status: { $nin: ['Completed'] } } },
      { $group: { _id: { department: '$department', status: '$status' }, count: { $sum: 1 }, hours: { $sum: '$estimatedHours' } } },
    ]),
    DailyReport.countDocuments({ date: today, user: { $in: userIds } }),
    Attendance.find({ user: { $in: userIds }, date: { $gte: addDays(today, -6), $lte: today } }).select('date status').lean(),
    Leave.countDocuments({ status: 'pending', user: { $in: userIds } }),
  ]);

  const byStatus = Object.fromEntries(taskCounts.map((t) => [t._id, t.count]));
  const totalTasks = taskCounts.reduce((s, t) => s + t.count, 0);
  const count = (states) => live.filter((r) => states.includes(r.state)).length;
  const scheduledToday = live.filter((r) => !['on-leave', 'weekly-off', 'holiday', 'not-started'].includes(r.state)).length;

  // Department-wise open workload.
  const depts = await Department.find(isManager(req.user) ? { _id: deptId(req.user) } : {}).lean();
  const workload = depts.map((d) => {
    const rows = deptLoad.filter((x) => String(x._id.department) === String(d._id));
    const s = (st) => rows.filter((r) => r._id.status === st).reduce((a, r) => a + r.count, 0);
    return {
      department: d.name,
      color: d.color,
      open: rows.reduce((a, r) => a + r.count, 0),
      inProgress: s('In Progress'),
      review: s('Under Review'),
      waiting: s('Assigned') + s('Not Started'),
      blocked: s('On Hold') + s('Delayed'),
      hours: rows.reduce((a, r) => a + (r.hours || 0), 0),
      employees: users.filter((u) => String(u.department?._id) === String(d._id)).length,
    };
  });

  // Per-employee open workload.
  const perEmployee = await Task.aggregate([
    { $match: { assignee: { $in: userIds }, status: { $nin: ['Completed'] } } },
    { $group: { _id: '$assignee', open: { $sum: 1 }, active: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } }, overdue: { $sum: { $cond: [{ $and: [{ $lt: ['$deadline', now] }, { $ne: ['$deadline', null] }] }, 1, 0] } }, hours: { $sum: '$estimatedHours' } } },
  ]);
  const peMap = Object.fromEntries(perEmployee.map((p) => [String(p._id), p]));

  // Last 7 days attendance trend.
  const trend = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - 6);
    const recs = weekRecords.filter((r) => r.date === d);
    return { date: d, present: recs.filter((r) => ['present', 'late'].includes(r.status)).length, late: recs.filter((r) => r.status === 'late').length, halfDay: recs.filter((r) => r.status === 'half-day').length };
  });

  const projects = await withStats(activeProjects);

  res.json({
    cards: {
      totalEmployees: users.length,
      scheduledToday,
      presentToday: count(['working', 'on-break', 'checked-out']),
      absentToday: count(['absent']),
      notCheckedIn: count(['not-checked-in']),
      onLeave: count(['on-leave']),
      currentlyWorking: count(['working']),
      onBreak: count(['on-break']),
      activeProjects: activeProjects.length,
      activeTasks: byStatus['In Progress'] || 0,
      completedTasks: byStatus.Completed || 0,
      pendingTasks: totalTasks - (byStatus.Completed || 0),
      overdueTasks: overdue,
      checkInsToday: live.filter((r) => r.record?.checkIn).length,
      checkOutsToday: live.filter((r) => r.record?.checkOut).length,
      reportsToday,
      pendingLeaves,
    },
    tasksByStatus: byStatus,
    live,
    taskUpdates,
    workload,
    employeeWorkload: live.map((r) => ({ user: r.user, state: r.state, ...(peMap[String(r.user._id)] || { open: 0, active: 0, overdue: 0, hours: 0 }) })).sort((a, b) => b.open - a.open),
    projects,
    deadlines: [
      ...deadlinesT.map((t) => ({ kind: 'task', _id: t._id, title: t.title, date: t.deadline, who: t.assignee, project: t.project?.name, status: t.status, priority: t.priority })),
      ...deadlinesP.map((p) => ({ kind: 'project', _id: p._id, title: p.name, date: p.deadline, project: p.client, status: p.status })),
    ].sort((a, b) => new Date(a.date) - new Date(b.date)),
    activity,
    trend,
  });
});

// Aggregation pipelines need real ObjectIds; convert a find()-style scope.
async function matchable(scope) {
  const { default: mongoose } = await import('mongoose');
  const toId = (v) => (typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v) ? new mongoose.Types.ObjectId(v) : v);
  const walk = (o) => {
    if (Array.isArray(o)) return o.map(walk);
    if (o && typeof o === 'object' && !(o instanceof Date) && !(o instanceof mongoose.Types.ObjectId)) return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)]));
    return toId(o);
  };
  return walk(scope);
}

/* ----------------------------- Employee view ----------------------------- */
router.get('/me', async (req, res) => {
  const u = req.user;
  const today = dateKey();
  const now = new Date();
  const month = currentMonth();
  const { from, to } = monthRange(month);
  const [rec, tasks, report, attendance, announcements, events, projects] = await Promise.all([
    Attendance.findOne({ user: u._id, date: today }),
    Task.find({ assignee: u._id, status: OPEN }).populate('project', 'name').populate('assignedBy', 'name').sort({ deadline: 1 }).limit(50),
    DailyReport.findOne({ user: u._id, date: today }).select('_id status createdAt'),
    buildAttendance([u], from, to),
    Announcement.find().populate('createdBy', 'name').sort({ pinned: -1, createdAt: -1 }).limit(5),
    Event.find({ end: { $gte: now }, start: { $lte: new Date(Date.now() + 14 * 864e5) }, ...(isAdmin(u) ? {} : { $or: [{ audience: 'all' }, ...(deptId(u) ? [{ audience: 'department', departments: deptId(u) }] : []), { attendees: u._id }] }) }).sort({ start: 1 }).limit(8),
    Project.find({ $or: [{ members: u._id }, { lead: u._id }], status: { $in: ['Active', 'Upcoming'] } }).select('name client deadline status category autoProgress progress'),
  ]);
  const completedThisMonth = await Task.countDocuments({ assignee: u._id, status: 'Completed', completedAt: { $gte: new Date(`${from}T00:00:00`) } });
  res.json({
    today: { record: rec, schedule: await shiftOn(u, today), workedMinutes: liveWorkedMinutes(rec, now) },
    tasks,
    taskCounts: {
      open: tasks.length,
      inProgress: tasks.filter((t) => t.status === 'In Progress').length,
      review: tasks.filter((t) => t.status === 'Under Review').length,
      overdue: tasks.filter((t) => t.deadline && t.deadline < now).length,
      completedThisMonth,
    },
    reportSubmitted: !!report,
    month: attendance.get(String(u._id)),
    announcements,
    events,
    projects: await withStats(projects),
  });
});

/* ------------------------- Development dashboard ------------------------ */
async function deptByCode(req, code) {
  if (req.query.department) return Department.findById(req.query.department).lean();
  return Department.findOne({ code }).lean();
}

router.get('/development', async (req, res) => {
  const dept = await deptByCode(req, 'DEV');
  if (!dept) return res.json({ department: null });
  if (!isAdmin(req.user) && deptId(req.user) !== String(dept._id)) return res.status(403).json({ message: 'This dashboard is for the development team' });
  const devs = await User.find({ department: dept._id, status: { $in: ['active', 'on-leave'] }, role: { $ne: 'admin' } }).populate('department', 'name color').sort({ name: 1 }).lean();
  const devIds = devs.map((d) => d._id);
  const today = dateKey();
  const now = new Date();
  const devCategories = ['Website Development', 'Application Development', 'UI/UX Design'];
  const [live, tasks, projectsRaw, reports] = await Promise.all([
    liveBoard(devs),
    Task.find({ $or: [{ department: dept._id }, { assignee: { $in: devIds } }] }).populate('assignee', 'name avatar').populate('project', 'name').sort({ updatedAt: -1 }).lean(),
    Project.find({ $or: [{ departments: dept._id }, { category: { $in: devCategories } }, { members: { $in: devIds } }] }).populate('members', 'name avatar').sort({ deadline: 1 }),
    DailyReport.find({ date: today, user: { $in: devIds } }).populate('user', 'name avatar').lean(),
  ]);
  const projects = await withStats(projectsRaw);
  const open = tasks.filter((t) => t.status !== 'Completed');
  const isOverdue = (t) => t.deadline && new Date(t.deadline) < now && t.status !== 'Completed';

  res.json({
    department: dept,
    summary: {
      developers: devs.length,
      working: live.filter((l) => l.state === 'working').length,
      activeTasks: open.filter((t) => t.status === 'In Progress').length,
      openBugs: open.filter((t) => t.type === 'Bug').length,
      fixedBugs: tasks.filter((t) => t.type === 'Bug' && t.status === 'Completed').length,
      modulesDone: tasks.filter((t) => t.type === 'Module' && t.status === 'Completed').length,
      modulesPending: open.filter((t) => t.type === 'Module').length,
      overdue: open.filter(isOverdue).length,
      activeProjects: projects.filter((p) => p.status === 'Active').length,
    },
    developers: live.map((l) => {
      const mine = open.filter((t) => String(t.assignee?._id) === String(l.user._id));
      return {
        ...l,
        current: mine.filter((t) => t.status === 'In Progress').map((t) => ({ _id: t._id, title: t.title, project: t.project?.name })),
        openTasks: mine.length,
        overdue: mine.filter(isOverdue).length,
        projects: [...new Set(mine.map((t) => t.project?.name).filter(Boolean))],
        reportSubmitted: reports.some((r) => String(r.user?._id) === String(l.user._id)),
      };
    }),
    projects: projects.filter((p) => p.status !== 'Completed').map((p) => ({
      ...p,
      modules: {
        done: tasks.filter((t) => String(t.project?._id) === String(p._id) && t.type === 'Module' && t.status === 'Completed').length,
        total: tasks.filter((t) => String(t.project?._id) === String(p._id) && t.type === 'Module').length,
      },
      bugs: open.filter((t) => String(t.project?._id) === String(p._id) && t.type === 'Bug').length,
    })),
    modules: tasks.filter((t) => t.type === 'Module').slice(0, 40),
    bugs: tasks.filter((t) => t.type === 'Bug').slice(0, 40),
    deadlines: open.filter((t) => t.deadline).sort((a, b) => new Date(a.deadline) - new Date(b.deadline)).slice(0, 12),
    activity: tasks.filter((t) => dateKey(new Date(t.updatedAt)) === today).slice(0, 20),
    reports,
  });
});

/* -------------------------- Marketing dashboard ------------------------- */
router.get('/marketing', async (req, res) => {
  const month = isMonth(req.query.month) ? req.query.month : currentMonth();
  const dept = await deptByCode(req, 'MKT');
  const canSeeAll = isAdmin(req.user) || (isManager(req.user) && dept && deptId(req.user) === String(dept._id));
  const q = canSeeAll ? { active: true } : { active: true, $or: [{ executive: req.user._id }, { team: req.user._id }] };
  const clients = await MarketingClient.find(q).populate('executive', 'name avatar').sort({ clientName: 1 });
  const rows = clients.map((c) => ({ _id: c._id, clientName: c.clientName, executive: c.executive, approvalStatus: c.approvalStatus, socialAccounts: c.socialAccounts, stats: clientStats(c, month) }));
  const sum = (fn) => rows.reduce((s, r) => s + fn(r.stats), 0);
  const execMap = {};
  for (const r of rows) {
    const key = r.executive?._id ? String(r.executive._id) : 'unassigned';
    execMap[key] ||= { executive: r.executive || null, clients: 0, posted: 0, planned: 0, pending: 0 };
    execMap[key].clients++;
    execMap[key].posted += r.stats.posted;
    execMap[key].planned += r.stats.planned;
    execMap[key].pending += r.stats.pendingCreatives;
  }
  // The team itself: same live view as the development dashboard, for admins and the team.
  let members = [];
  let teamTasks = [];
  if (dept && (isAdmin(req.user) || deptId(req.user) === String(dept._id))) {
    const team = await User.find({ department: dept._id, status: { $in: ['active', 'on-leave'] }, role: { $ne: 'admin' } }).populate('department', 'name color').sort({ name: 1 }).lean();
    const ids = team.map((u) => u._id);
    const now = new Date();
    const [live, open, reports] = await Promise.all([
      liveBoard(team),
      Task.find({ assignee: { $in: ids }, status: OPEN }).populate('assignee', 'name avatar').populate('project', 'name').sort({ deadline: 1 }).lean(),
      DailyReport.find({ date: dateKey(), user: { $in: ids } }).select('user').lean(),
    ]);
    members = live.map((l) => {
      const mine = open.filter((t) => String(t.assignee?._id) === String(l.user._id));
      return {
        ...l,
        current: mine.filter((t) => t.status === 'In Progress').map((t) => ({ _id: t._id, title: t.title, project: t.project?.name })),
        openTasks: mine.length,
        overdue: mine.filter((t) => t.deadline && new Date(t.deadline) < now).length,
        reportSubmitted: reports.some((r) => String(r.user) === String(l.user._id)),
      };
    });
    teamTasks = [...open.filter((t) => t.deadline), ...open.filter((t) => !t.deadline)].slice(0, 30);
  }
  res.json({
    month,
    department: dept,
    members,
    tasks: teamTasks,
    totals: {
      clients: rows.length,
      posts: { done: sum((s) => s.posts.done), target: sum((s) => s.posts.target) },
      reels: { done: sum((s) => s.reels.done), target: sum((s) => s.reels.target) },
      stories: { done: sum((s) => s.stories.done), target: sum((s) => s.stories.target) },
      pendingCreatives: sum((s) => s.pendingCreatives),
      approvalsPending: sum((s) => s.approvalsPending),
      seo: { done: sum((s) => s.seo.done), total: sum((s) => s.seo.total) },
      campaignsRunning: sum((s) => s.campaigns.running),
      captions: { done: sum((s) => s.captions.done), total: sum((s) => s.captions.total) },
    },
    clients: rows,
    executives: Object.values(execMap),
  });
});

export default router;
