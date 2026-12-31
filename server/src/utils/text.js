const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-02-01" or a Date → "1 Feb 2027" */
export function dayText(d) {
  if (d instanceof Date) return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  const [y, m, day] = String(d).split('-').map(Number);
  return `${day} ${MONTHS[m - 1]} ${y}`;
}

/** "1 Feb 2027 to 3 Feb 2027", or just the day when both are the same */
export const periodText = (from, to) => (from === to ? dayText(from) : `${dayText(from)} to ${dayText(to)}`);

/** 12-hour clock: "12:18 PM" */
export const timeText = (d) => `${(d.getHours() + 11) % 12 + 1}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;

/** "14:30" → "2:30 PM" */
export const clockText = (t) => { const [h, m] = String(t).split(':'); return `${(Number(h) + 11) % 12 + 1}:${m} ${Number(h) >= 12 ? 'PM' : 'AM'}`; };

/** 78 → "1h 18 min", 15 → "15 min", 120 → "2h" */
export function durationText(mins) {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  return [h && `${h}h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' ');
}

/** Dates written as 2027-02-01 inside a text → 1 Feb 2027 */
export const readable = (s) => (typeof s === 'string' ? s.replace(/\b\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, dayText).replace(/(\d{4}) → (\d{1,2} [A-Z][a-z]{2} \d{4})/g, '$1 to $2') : s);
