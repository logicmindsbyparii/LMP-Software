import { clockText, dayText, timeText } from './text.js';
import { env } from '../config/env.js';
import { Task, User, Attendance, Leave, DailyReport } from '../models/index.js';
import { notify, notifyAdmins } from './activity.js';
import { emitChange } from './realtime.js';
import { dayShifts } from './dayShift.js';
import { holidayKeys } from './attendance.js';
import { dateKey, dayOfWeek, minutesOfDay, toMinutes } from './time.js';

async function taskReminders() {
  const now = new Date();
  const soon = new Date(now.getTime() + 24 * 3600 * 1000);

  const dueSoon = await Task.find({ status: { $ne: 'Completed' }, deadline: { $gt: now, $lte: soon }, 'reminders.dueSoon': { $ne: true } });
  for (const t of dueSoon) {
    await notify(t.assignee, { type: 'task-due', title: 'Deadline approaching', message: `"${t.title}" is due ${dayText(t.deadline)}, ${timeText(t.deadline)}`, link: `/tasks?open=${t._id}` });
    t.reminders = { ...t.reminders, dueSoon: true };
    await t.save();
  }

  const overdue = await Task.find({ status: { $ne: 'Completed' }, deadline: { $lte: now }, 'reminders.overdue': { $ne: true } });
  for (const t of overdue) {
    await notify([t.assignee, t.assignedBy], { personal: true, type: 'task-overdue', title: 'Task overdue', message: `"${t.title}" passed its deadline (${dayText(t.deadline)}, ${timeText(t.deadline)})`, link: `/tasks?open=${t._id}` });
    const person = await User.findById(t.assignee).select('name');
    await notifyAdmins({ by: [t.assignee, t.assignedBy], type: 'task-overdue', title: 'Task overdue', message: `${person?.name || 'Employee'}: "${t.title}" passed its deadline (${dayText(t.deadline)}, ${timeText(t.deadline)})`, link: `/tasks?open=${t._id}` });
    if (['Not Started', 'Assigned', 'In Progress'].includes(t.status)) t.status = 'Delayed';
    t.reminders = { ...t.reminders, overdue: true };
    await t.save();
  }
  if (dueSoon.length || overdue.length) emitChange('tasks', 'dashboard');
}

async function attendanceReminders() {
  const date = dateKey();
  if (date < env.attendanceStart) return;
  const now = minutesOfDay(new Date());
  if ((await holidayKeys(date, date)).has(date)) return;
  const users = await User.find({ status: 'active', role: { $ne: 'admin' } }).lean();
  const [records, leaves, reports, shifts] = await Promise.all([
    Attendance.find({ date }).lean(),
    Leave.find({ status: 'approved', from: { $lte: date }, to: { $gte: date } }).lean(),
    DailyReport.find({ date }).select('user').lean(),
    dayShifts(users.map((u) => u._id), date),
  ]);
  const rec = new Map(records.map((r) => [String(r.user), r]));
  const onLeave = new Set(leaves.map((l) => String(l.user)));
  const reported = new Set(reports.map((r) => String(r.user)));

  for (const u of users) {
    const id = String(u._id);
    if (onLeave.has(id) || (u.weeklyOff || []).includes(dayOfWeek(date))) continue;
    const r = rec.get(id);
    const shift = shifts.get(id) || u.schedule;
    const start = toMinutes(shift?.start);
    const end = toMinutes(shift?.end);
    if (!r?.checkIn && now >= start + 15 && now < end) {
      await notify(u._id, { type: 'attendance', title: 'Attendance reminder', message: `Your shift started at ${clockText(shift.start)}. Don't forget to check in.`, link: '/attendance', key: `checkin-${date}` });
    }
    if (r?.checkIn && !reported.has(id) && now >= end - 30) {
      await notify(u._id, { type: 'report', title: 'Daily report reminder', message: 'Please submit your daily work report before you leave.', link: '/daily-reports', key: `report-${date}` });
    }
    if (r?.checkIn && !r.checkOut && now >= end + 60) {
      await notify(u._id, { type: 'attendance', title: 'Check-out reminder', message: `Your shift ended at ${clockText(shift.end)}. Remember to check out.`, link: '/attendance', key: `checkout-${date}` });
    }
  }
}

export async function runReminders() {
  try {
    await taskReminders();
    await attendanceReminders();
  } catch (e) {
    console.error('[scheduler]', e.message);
  }
}

export function startScheduler() {
  setTimeout(runReminders, 10_000);
  setInterval(runReminders, 5 * 60 * 1000);
}
