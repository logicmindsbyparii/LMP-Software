import { env } from '../config/env.js';
import { Attendance, DayShift, Event, Leave } from '../models/index.js';
import { dateKey, dayOfWeek, eachDay, minutesOfDay, toMinutes, startOfDay, endOfDay } from './time.js';

const diffMin = (a, b) => Math.max(0, Math.round((b - a) / 60000));

export function breakMinutesOf(rec, now = new Date()) {
  return (rec.breaks || []).reduce((sum, b) => sum + diffMin(b.start, b.end || rec.checkOut || now), 0);
}

/** Minutes worked so far (live while checked in). */
export function liveWorkedMinutes(rec, now = new Date()) {
  if (!rec?.checkIn) return 0;
  return Math.max(0, diffMin(rec.checkIn, rec.checkOut || now) - breakMinutesOf(rec, now));
}

/** Recalculate late / early / worked / overtime / status for an attendance record. */
export function computeAttendance(rec, schedule) {
  if (!rec.expectedIn) rec.expectedIn = schedule?.start || '11:00';
  if (!rec.expectedOut) rec.expectedOut = schedule?.end || '18:00';
  const expStart = toMinutes(rec.expectedIn);
  const expEnd = toMinutes(rec.expectedOut);
  const expected = expEnd - expStart;

  rec.lateMinutes = rec.checkIn ? Math.max(0, minutesOfDay(rec.checkIn) - expStart) : 0;
  rec.breakMinutes = rec.checkIn ? breakMinutesOf(rec) : 0;
  if (rec.checkIn && rec.checkOut) {
    rec.workedMinutes = liveWorkedMinutes(rec);
    rec.earlyMinutes = Math.max(0, expEnd - minutesOfDay(rec.checkOut));
    rec.overtimeMinutes = Math.max(0, rec.workedMinutes - expected);
  } else {
    rec.workedMinutes = 0;
    rec.earlyMinutes = 0;
    rec.overtimeMinutes = 0;
  }

  if (rec.statusLocked || ['leave', 'holiday'].includes(rec.status)) return rec;
  if (!rec.checkIn) rec.status = 'absent';
  else if (rec.halfDay) rec.status = 'half-day'; // planned by an admin
  else if (rec.checkOut && rec.workedMinutes < expected / 2) rec.status = 'half-day';
  else if (rec.lateMinutes > env.lateGraceMinutes) rec.status = 'late';
  else rec.status = 'present';
  return rec;
}

/** Live state of one employee for today. */
export function liveState(rec, { onLeave, weeklyOff, holiday }) {
  if (rec?.checkIn && !rec.checkOut) return rec.breaks?.some((b) => !b.end) ? 'on-break' : 'working';
  if (rec?.checkOut) return 'checked-out';
  if (dateKey() < env.attendanceStart) return 'not-started';
  if (holiday) return 'holiday';
  if (onLeave) return 'on-leave';
  if (weeklyOff) return 'weekly-off';
  return 'not-checked-in';
}

/**
 * Build per-day attendance (including virtual absent / weekly-off / holiday / leave
 * days) for a list of users across a date range. Returns Map<userId, {days, summary}>.
 */
export async function buildAttendance(users, from, to) {
  const ids = users.map((u) => u._id);
  const [records, leaves, holidays, shifts] = await Promise.all([
    Attendance.find({ user: { $in: ids }, date: { $gte: from, $lte: to } }).lean(),
    Leave.find({ user: { $in: ids }, status: 'approved', from: { $lte: to }, to: { $gte: from } }).lean(),
    holidayKeys(from, to),
    DayShift.find({ user: { $in: ids }, date: { $gte: from, $lte: to } }).lean(),
  ]);
  const shiftMap = new Map(shifts.map((s) => [`${s.user}|${s.date}`, s]));
  const recMap = new Map(records.map((r) => [`${r.user}|${r.date}`, r]));
  const today = dateKey();
  const days = eachDay(from, to);
  const result = new Map();

  for (const u of users) {
    const joinedOn = u.joiningDate ? dateKey(new Date(u.joiningDate)) : '0000-00-00';
    const joined = joinedOn > env.attendanceStart ? joinedOn : env.attendanceStart;
    const myLeaves = leaves.filter((l) => String(l.user) === String(u._id));
    const summary = { present: 0, late: 0, halfDay: 0, absent: 0, leave: 0, holiday: 0, weeklyOff: 0, workingDays: 0, workedMinutes: 0, overtimeMinutes: 0, lateMinutes: 0, earlyMinutes: 0, missingCheckout: 0, expectedMinutes: 0 };
    const list = days.map((d) => {
      const rec = recMap.get(`${u._id}|${d}`);
      const shift = shiftMap.get(`${u._id}|${d}`);
      let status = null;
      const isOff = (u.weeklyOff || []).includes(dayOfWeek(d));
      if (rec) {
        status = rec.status;
        if (rec.checkIn && !rec.checkOut && d < today) summary.missingCheckout++;
      } else if (d < joined) status = null;
      else if (holidays.has(d)) status = 'holiday';
      else if (myLeaves.some((l) => l.from <= d && l.to >= d)) status = 'leave';
      else if (isOff) status = 'weekly-off';
      else if (d < today) status = 'absent';
      else if (d === today) status = 'pending';

      if (status === 'present') summary.present++;
      if (status === 'late') { summary.present++; summary.late++; }
      if (status === 'half-day') summary.halfDay++;
      if (status === 'absent') summary.absent++;
      if (status === 'leave') summary.leave++;
      if (status === 'holiday') summary.holiday++;
      if (status === 'weekly-off') summary.weeklyOff++;
      if (['present', 'late', 'half-day', 'absent'].includes(status)) {
        summary.workingDays++;
        summary.expectedMinutes += Math.max(0, toMinutes(rec?.expectedOut || shift?.end || u.schedule?.end) - toMinutes(rec?.expectedIn || shift?.start || u.schedule?.start));
      }
      if (rec) {
        summary.workedMinutes += rec.workedMinutes || 0;
        summary.overtimeMinutes += rec.overtimeMinutes || 0;
        summary.lateMinutes += rec.lateMinutes || 0;
        summary.earlyMinutes += rec.earlyMinutes || 0;
      }
      return { date: d, status, record: rec || null, shift: shift ? { start: shift.start, end: shift.end, halfDay: shift.halfDay } : undefined };
    });
    summary.attendanceRate = summary.workingDays ? Math.round(((summary.present + summary.halfDay * 0.5) / summary.workingDays) * 100) : 0;
    result.set(String(u._id), { days: list, summary });
  }
  return result;
}

/** Set of YYYY-MM-DD keys that are company holidays in the range. */
export async function holidayKeys(from, to) {
  const events = await Event.find({ type: 'holiday', start: { $lte: endOfDay(to) }, end: { $gte: startOfDay(from) } }).lean();
  const set = new Set();
  for (const e of events) {
    const s = dateKey(new Date(e.start));
    const en = dateKey(new Date(e.end));
    for (const d of eachDay(s < from ? from : s, en > to ? to : en)) set.add(d);
  }
  return set;
}
