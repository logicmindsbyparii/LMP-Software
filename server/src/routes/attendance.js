import { clockText, dayText, durationText, timeText } from '../utils/text.js';
import { Router } from 'express';
import { Attendance, DayShift, User, ATTENDANCE_STATUSES } from '../models/index.js';
import { ApiError } from '../middleware/error.js';
import { allow } from '../middleware/auth.js';
import { adminIds, logActivity, notify, notifyAdmins } from '../utils/activity.js';
import { emitChange } from '../utils/realtime.js';
import { buildAttendance, computeAttendance, liveWorkedMinutes } from '../utils/attendance.js';
import { assertCanSeeUser, isAdmin, scopedUsers, userScope } from '../utils/access.js';
import { addDays, currentMonth, dateKey, isDateKey, isMonth, monthRange, toMinutes } from '../utils/time.js';
import { applyShift, shiftOn } from '../utils/dayShift.js';
import { liveBoard } from '../utils/liveBoard.js';
import { env } from '../config/env.js';

const router = Router();

const todayRecord = (userId) => Attendance.findOne({ user: userId, date: dateKey() });

async function respondToday(req, res) {
  const rec = await todayRecord(req.user._id);
  res.json({ record: rec, schedule: await shiftOn(req.user), workedMinutes: liveWorkedMinutes(rec), serverTime: new Date() });
}

/* ------------------------------ Self service ----------------------------- */
router.get('/today', respondToday);

router.post('/check-in', async (req, res) => {
  const date = dateKey();
  if (date < env.attendanceStart) throw new ApiError(400, `Attendance starts on ${env.attendanceStart.split('-').reverse().join('-')}`);
  let rec = await Attendance.findOne({ user: req.user._id, date });
  if (rec?.checkIn) throw new ApiError(400, 'You have already checked in today');
  if (!rec) rec = new Attendance({ user: req.user._id, date, department: req.user.department?._id });
  rec.checkIn = new Date();
  rec.checkInIp = req.ip;
  if (rec.status === 'absent') rec.status = 'present';
  applyShift(rec, await shiftOn(req.user, date));
  computeAttendance(rec, req.user.schedule);
  await rec.save();
  const isLate = rec.lateMinutes > env.lateGraceMinutes;
  logActivity(req, 'check-in', 'attendance', rec._id, `${req.user.name} checked in at ${timeText(rec.checkIn)}${isLate ? ` (late by ${durationText(rec.lateMinutes)})` : ''}`);
  notify((await adminIds()).filter((id) => String(id) !== String(req.user._id)), { by: req.user._id, type: 'attendance', title: 'Check-in', message: `${req.user.name} checked in at ${timeText(rec.checkIn)}${isLate ? `, ${durationText(rec.lateMinutes)} late` : ''}`, link: '/attendance' });
  emitChange('attendance');
  return respondToday(req, res);
});

router.post('/check-out', async (req, res) => {
  const rec = await todayRecord(req.user._id);
  if (!rec?.checkIn) throw new ApiError(400, 'You have not checked in today');
  if (rec.checkOut) throw new ApiError(400, 'You have already checked out today');
  const now = new Date();
  rec.breaks.forEach((b) => { if (!b.end) b.end = now; });
  rec.checkOut = now;
  computeAttendance(rec, req.user.schedule);
  await rec.save();
  logActivity(req, 'check-out', 'attendance', rec._id, `${req.user.name} checked out at ${timeText(now)} · worked ${Math.floor(rec.workedMinutes / 60)}h ${rec.workedMinutes % 60}m`);
  emitChange('attendance');
  return respondToday(req, res);
});

router.post('/break/start', async (req, res) => {
  const rec = await todayRecord(req.user._id);
  if (!rec?.checkIn || rec.checkOut) throw new ApiError(400, 'You need to be checked in to start a break');
  if (rec.breaks.some((b) => !b.end)) throw new ApiError(400, 'You are already on a break');
  rec.breaks.push({ start: new Date() });
  await rec.save();
  logActivity(req, 'break-start', 'attendance', rec._id, `${req.user.name} started a break`);
  emitChange('attendance');
  return respondToday(req, res);
});

router.post('/break/end', async (req, res) => {
  const rec = await todayRecord(req.user._id);
  const open = rec?.breaks.find((b) => !b.end);
  if (!open) throw new ApiError(400, 'You are not on a break');
  open.end = new Date();
  computeAttendance(rec, req.user.schedule);
  await rec.save();
  logActivity(req, 'break-end', 'attendance', rec._id, `${req.user.name} ended a break`);
  emitChange('attendance');
  return respondToday(req, res);
});

/* ------------------------- Calendar / history view ----------------------- */
// Month view for one user (employees: self only).
router.get('/calendar', async (req, res) => {
  const month = isMonth(req.query.month) ? req.query.month : currentMonth();
  const userId = req.query.user || req.user._id;
  await assertCanSeeUser(req.user, userId);
  const user = await User.findById(userId).populate('department', 'name code color').lean();
  if (!user) throw new ApiError(404, 'Employee not found');
  const { from, to } = monthRange(month);
  const map = await buildAttendance([user], from, to);
  res.json({ user, month, ...map.get(String(user._id)) });
});

/* ---------------------------- Admin / manager ---------------------------- */
// Live board for today.
router.get('/live', allow('admin', 'manager'), async (req, res) => {
  const users = await scopedUsers(req.user, { department: req.query.department });
  res.json({ date: dateKey(), rows: await liveBoard(users) });
});

// Raw records with filters.
router.get('/', allow('admin', 'manager'), async (req, res) => {
  const { from, to, user, status, department } = req.query;
  const q = { ...(await userScope(req.user)) };
  if (user) {
    await assertCanSeeUser(req.user, user);
    q.user = user;
  }
  if (department && req.user.role === 'admin') q.department = department;
  if (status) q.status = status;
  q.date = { $gte: isDateKey(from) ? from : monthRange(currentMonth()).from, $lte: isDateKey(to) ? to : dateKey() };
  const records = await Attendance.find(q)
    .populate({ path: 'user', select: 'name employeeId avatar designation department', populate: { path: 'department', select: 'name code color' } })
    .populate('corrections.by', 'name')
    .sort({ date: -1, checkIn: 1 })
    .limit(2000);
  res.json(records);
});

/* --------------------------- Corrections (admin) ------------------------- */
const snapshot = (r) => ({ checkIn: r.checkIn, checkOut: r.checkOut, status: r.status, note: r.note });
const parseTime = (date, t) => (t ? new Date(`${date}T${t}:00`) : null);

async function applyCorrection(req, rec, user) {
  const { checkIn, checkOut, status, note, reason } = req.body;
  if (!reason || String(reason).trim().length < 3) throw new ApiError(400, 'A reason is required for every attendance correction');
  if (status && !ATTENDANCE_STATUSES.includes(status)) throw new ApiError(400, 'Invalid status');
  const before = snapshot(rec);
  if (checkIn !== undefined) rec.checkIn = parseTime(rec.date, checkIn);
  if (checkOut !== undefined) rec.checkOut = parseTime(rec.date, checkOut);
  if (rec.checkIn && rec.checkOut && rec.checkOut <= rec.checkIn) throw new ApiError(400, 'Check-out must be after check-in');
  if (!rec.checkOut) rec.breaks.forEach((b) => { if (b.end && rec.checkIn && b.start < rec.checkIn) b.start = rec.checkIn; });
  if (note !== undefined) rec.note = note;
  if (status) {
    rec.status = status;
    rec.statusLocked = true;
  } else rec.statusLocked = false;
  computeAttendance(rec, user.schedule);
  rec.corrections.push({ by: req.user._id, reason, before, after: snapshot(rec) });
  await rec.save();
  logActivity(req, 'correct', 'attendance', rec._id, `Corrected attendance of ${user.name} for ${dayText(rec.date)}: ${reason}`, { before, after: snapshot(rec) });
  notify(user._id, { type: 'attendance', title: 'Attendance record updated', message: `Your attendance for ${dayText(rec.date)} was corrected by ${req.user.name}. Reason: ${reason}`, link: '/attendance' });
  notifyAdmins({ by: [req.user._id, user._id], type: 'attendance', title: 'Attendance record updated', message: `${req.user.name} corrected ${user.name}'s attendance for ${dayText(rec.date)}. Reason: ${reason}`, link: '/attendance' });
  emitChange('attendance');
  return rec;
}

/* ------------------- Times for one day only (e.g. half day) ---------------- */
const mayChangeTimes = (req, _res, next) => {
  if (!isAdmin(req.user) && !req.user.canSetTimes) throw new ApiError(403, 'You do not have permission for this action');
  next();
};
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const staff = () => User.find({ role: { $ne: 'admin' }, status: { $in: ['active', 'on-leave'] } }).select('name avatar department schedule').sort({ name: 1 });

/** The people whose times can be changed, with their regular shift. */
router.get('/shift-people', mayChangeTimes, async (_req, res) => {
  res.json(await staff().populate('department', 'name code').lean());
});

router.get('/day-shifts', mayChangeTimes, async (_req, res) => {
  res.json(await DayShift.find({ date: { $gte: dateKey() } }).populate('user', 'name avatar').sort({ date: 1 }).limit(100).lean());
});

/** Today's record follows the times right away when the person has already checked in. */
async function refreshRecord(user, date) {
  const rec = await Attendance.findOne({ user: user._id, date });
  if (!rec) return;
  applyShift(rec, await shiftOn(user, date));
  computeAttendance(rec, user.schedule);
  await rec.save();
}

const regularTime = (user) => `${clockText(user.schedule.start)} to ${clockText(user.schedule.end)}`;

function tellPerson(user, date, times) {
  const regular = regularTime(user);
  notify(user._id, { type: 'attendance', title: times ? 'Your time was changed for one day' : 'Regular time again', message: times ? `${dayText(date)}: ${times}. After that your regular time applies, ${regular}.` : `${dayText(date)}: your regular time applies, ${regular}.`, link: '/attendance' });
}

function announceShift(req, user, date, times) {
  tellPerson(user, date, times);
  notifyAdmins({ by: [req.user._id, user._id], type: 'attendance', title: times ? 'Time changed for one day' : 'Regular time again', message: `${user.name}, ${dayText(date)}: ${times || regularTime(user)}, set by ${req.user.name}`, link: '/attendance' });
}

router.put('/day-shifts', mayChangeTimes, async (req, res) => {
  const { user: userId, date, start, end, note } = req.body;
  const halfDay = req.body.halfDay !== false;
  if (!isDateKey(date) || date < dateKey()) throw new ApiError(400, 'Choose today or a later date');
  if (!isAdmin(req.user) && String(userId) === String(req.user._id)) throw new ApiError(403, 'Ask an admin to change your own time');
  if (![start, end].every((t) => TIME.test(t))) throw new ApiError(400, 'Enter a start and an end time');
  if (toMinutes(end) <= toMinutes(start)) throw new ApiError(400, 'The end time must be after the start time');
  const user = await User.findById(userId);
  if (!user || user.role === 'admin' || user.status === 'terminated') throw new ApiError(400, 'Choose an employee');
  const saved = await DayShift.findOneAndUpdate({ user: user._id, date }, { $set: { start, end, halfDay, everyone: false, note: String(note || '').trim().slice(0, 200), by: req.user._id }, $unset: { before: 1 } }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
  await refreshRecord(user, date);
  const times = `${clockText(start)} to ${clockText(end)}${halfDay ? ' (half day)' : ''}`;
  logActivity(req, 'update', 'attendance', saved._id, `Changed ${user.name}'s time for ${dayText(date)}: ${times}`);
  announceShift(req, user, date, times);
  emitChange('attendance');
  res.json(saved);
});

const giveBack = (s) => DayShift.updateOne({ _id: s._id }, { $set: { end: s.before.end, halfDay: s.before.halfDay, note: s.before.note || '', everyone: false }, $unset: { before: 1 } });

// One check-out time for the whole office on one day. Everyone still starts at their own time.
router.put('/day-shifts/everyone', mayChangeTimes, async (req, res) => {
  const { date, end } = req.body;
  const halfDay = req.body.halfDay !== false;
  const note = String(req.body.note || '').trim().slice(0, 200);
  if (!isDateKey(date) || date < dateKey()) throw new ApiError(400, 'Choose today or a later date');
  if (!TIME.test(end)) throw new ApiError(400, 'Enter a check-out time');
  const users = await staff();
  const own = new Map((await DayShift.find({ user: { $in: users.map((u) => u._id) }, date }).lean()).map((s) => [String(s.user), s]));
  const changed = [];
  const skipped = []; // their day starts at or after that time
  await Promise.all(users.map(async (u) => {
    const mine = own.get(String(u._id));
    const start = mine?.start || u.schedule?.start;
    if (toMinutes(end) <= toMinutes(start)) return skipped.push(u);
    const before = mine?.everyone ? mine.before : mine && { end: mine.end, halfDay: mine.halfDay, note: mine.note };
    if (before?.end && before.end <= end) {
      // Already leaves earlier: their own change stays.
      if (mine.everyone) {
        await giveBack(mine);
        await refreshRecord(u, date);
      }
      return;
    }
    await DayShift.findOneAndUpdate({ user: u._id, date }, { $set: { start, end, halfDay, note, everyone: true, by: req.user._id, ...(before && { before }) } }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
    await refreshRecord(u, date);
    changed.push({ u, times: `${clockText(start)} to ${clockText(end)}${halfDay ? ' (half day)' : ''}` });
  }));
  if (!changed.length) throw new ApiError(400, 'Nobody works past that time on this day');
  const text = `${dayText(date)}: check-out for everyone at ${clockText(end)}${halfDay ? ' (half day)' : ''}`;
  logActivity(req, 'update', 'attendance', null, text);
  for (const { u, times } of changed) if (String(u._id) !== String(req.user._id)) tellPerson(u, date, times);
  notifyAdmins({ by: [req.user._id, ...changed.map(({ u }) => u._id)], type: 'attendance', title: 'Time changed for everyone', message: `${text}, set by ${req.user.name}`, link: '/attendance' });
  emitChange('attendance');
  res.json({ changed: changed.length, skipped: skipped.map((u) => u.name) });
});

/** Undo the change for everyone: people get back their own change for that day, or their regular time. */
router.delete('/day-shifts/everyone/:date', mayChangeTimes, async (req, res) => {
  const { date } = req.params;
  if (!isDateKey(date) || date < dateKey()) throw new ApiError(400, 'That day is over. Correct the attendance record instead');
  const list = await DayShift.find({ date, everyone: true });
  if (!list.length) throw new ApiError(404, 'This change was already removed');
  const users = await User.find({ _id: { $in: list.map((s) => s.user) } });
  await Promise.all(list.map(async (s) => {
    if (s.before?.end) await giveBack(s);
    else await s.deleteOne();
    const u = users.find((x) => String(x._id) === String(s.user));
    if (!u) return;
    await refreshRecord(u, date);
    if (String(u._id) !== String(req.user._id)) tellPerson(u, date, s.before?.end && `${clockText(s.start)} to ${clockText(s.before.end)}${s.before.halfDay ? ' (half day)' : ''}`);
  }));
  logActivity(req, 'delete', 'attendance', null, `${dayText(date)}: regular time again for everyone`);
  notifyAdmins({ by: [req.user._id, ...users.map((u) => u._id)], type: 'attendance', title: 'Regular time again', message: `${dayText(date)}: regular time again for everyone, set by ${req.user.name}`, link: '/attendance' });
  emitChange('attendance');
  res.json({ message: 'Regular time applies again' });
});

router.delete('/day-shifts/:id', mayChangeTimes, async (req, res) => {
  const shift = await DayShift.findById(req.params.id);
  if (!shift) throw new ApiError(404, 'This change was already removed');
  if (shift.date < dateKey()) throw new ApiError(400, 'That day is over. Correct the attendance record instead');
  if (!isAdmin(req.user) && String(shift.user) === String(req.user._id)) throw new ApiError(403, 'Ask an admin to change your own time');
  await shift.deleteOne();
  const user = await User.findById(shift.user);
  if (user) {
    await refreshRecord(user, shift.date);
    logActivity(req, 'delete', 'attendance', shift._id, `${user.name}: regular time again on ${dayText(shift.date)}`);
    announceShift(req, user, shift.date);
  }
  emitChange('attendance');
  res.json({ message: 'Regular time applies again' });
});

/* ------------------- Check-out for someone who forgot it ------------------ */
const stillOpen = (req) => ({
  date: { $gte: addDays(dateKey(), -31), $lte: dateKey() },
  checkIn: { $ne: null },
  checkOut: null,
  ...(!isAdmin(req.user) && { user: { $ne: req.user._id } }), // their own goes through the normal button or an admin
});

router.get('/open', mayChangeTimes, async (req, res) => {
  res.json(await Attendance.find(stillOpen(req)).select('user date checkIn expectedOut').populate('user', 'name avatar').sort({ date: -1, checkIn: 1 }).lean());
});

router.put('/open/:id', mayChangeTimes, async (req, res) => {
  const { time } = req.body;
  if (!TIME.test(time)) throw new ApiError(400, 'Enter a check-out time');
  const rec = await Attendance.findById(req.params.id);
  if (!rec?.checkIn) throw new ApiError(404, 'Attendance record not found');
  if (!isAdmin(req.user) && String(rec.user) === String(req.user._id)) throw new ApiError(403, 'Ask an admin to correct your own check-out');
  if (rec.checkOut) throw new ApiError(400, `Already checked out at ${timeText(rec.checkOut)}`);
  const at = parseTime(rec.date, time);
  if (at <= rec.checkIn) throw new ApiError(400, `Check-out must be after the check-in at ${timeText(rec.checkIn)}`);
  if (at > new Date()) throw new ApiError(400, 'This time has not come yet');
  const user = await User.findById(rec.user);
  if (!user) throw new ApiError(404, 'Employee not found');
  const before = snapshot(rec);
  // Breaks end with the day at the latest.
  rec.breaks = rec.breaks.filter((b) => b.start < at);
  rec.breaks.forEach((b) => { if (!b.end || b.end > at) b.end = at; });
  rec.checkOut = at;
  computeAttendance(rec, user.schedule);
  rec.corrections.push({ by: req.user._id, reason: 'Forgot to check out', before, after: snapshot(rec) });
  await rec.save();
  const day = rec.date === dateKey() ? '' : ` on ${dayText(rec.date)}`;
  logActivity(req, 'check-out', 'attendance', rec._id, `${req.user.name} checked out ${user.name}${day} at ${timeText(at)} · worked ${durationText(rec.workedMinutes)}`);
  notify(user._id, { type: 'attendance', title: 'You were checked out', message: `${req.user.name} set your check-out${day} to ${timeText(at)}, because it was missing.`, link: '/attendance' });
  notifyAdmins({ by: [req.user._id, user._id], type: 'attendance', title: 'Check-out', message: `${req.user.name} checked out ${user.name}${day} at ${timeText(at)}`, link: '/attendance' });
  emitChange('attendance');
  res.json({ message: 'Checked out' });
});

router.put('/:id', allow('admin'), async (req, res) => {
  const rec = await Attendance.findById(req.params.id);
  if (!rec) throw new ApiError(404, 'Attendance record not found');
  const user = await User.findById(rec.user);
  res.json(await applyCorrection(req, rec, user));
});

// Create a record for a date that has none (e.g. forgot to check in, mark leave / absent).
router.post('/manual', allow('admin'), async (req, res) => {
  const { user: userId, date } = req.body;
  if (!isDateKey(date)) throw new ApiError(400, 'A valid date is required');
  if (date > dateKey()) throw new ApiError(400, 'Cannot create attendance for a future date');
  const user = await User.findById(userId);
  if (!user) throw new ApiError(404, 'Employee not found');
  let rec = await Attendance.findOne({ user: user._id, date });
  if (!rec) {
    rec = new Attendance({ user: user._id, date, department: user.department });
    applyShift(rec, await shiftOn(user, date));
  }
  res.status(201).json(await applyCorrection(req, rec, user));
});

export default router;
