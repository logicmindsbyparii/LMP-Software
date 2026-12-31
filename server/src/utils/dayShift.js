import { DayShift } from '../models/index.js';
import { dateKey } from './time.js';

/** Shift times an admin set for one day only: Map of user id → { start, end, halfDay, note }. */
export async function dayShifts(userIds, date = dateKey()) {
  const list = await DayShift.find({ user: { $in: userIds }, date }).select('user start end halfDay note').lean();
  return new Map(list.map((s) => [String(s.user), { start: s.start, end: s.end, halfDay: !!s.halfDay, note: s.note, oneDay: true }]));
}

/** The times that count for this person on this day: the one-day change when there is one, otherwise the regular shift. */
export async function shiftOn(user, date = dateKey()) {
  return (await dayShifts([user._id], date)).get(String(user._id)) || user.schedule;
}

/** Put those times on the day's attendance record. */
export function applyShift(rec, shift) {
  rec.expectedIn = shift?.start;
  rec.expectedOut = shift?.end;
  rec.halfDay = !!shift?.halfDay;
}
