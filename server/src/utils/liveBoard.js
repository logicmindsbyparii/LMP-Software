import { env } from '../config/env.js';
import { Attendance, Leave } from '../models/index.js';
import { holidayKeys, liveState, liveWorkedMinutes } from './attendance.js';
import { dayShifts } from './dayShift.js';
import { dateKey, dayOfWeek, minutesOfDay, toMinutes } from './time.js';

/** Today for each of these people: times that count, attendance record, state and minutes worked. Used by the dashboard and the attendance page. */
export async function liveBoard(users) {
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
      user: { _id: u._id, name: u.name, avatar: u.avatar, designation: u.designation, employeeId: u.employeeId, department: u.department },
      schedule,
      record: rec,
      state,
      workedMinutes: liveWorkedMinutes(rec, now),
    };
  });
}
