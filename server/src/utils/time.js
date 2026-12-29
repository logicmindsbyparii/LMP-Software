export const pad = (n) => String(n).padStart(2, '0');

/** Local calendar date as YYYY-MM-DD. */
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return h * 60 + m;
};
export const minutesOfDay = (d) => d.getHours() * 60 + d.getMinutes();
export const hhmm = (d) => (d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '');

/** Date at local midnight for a YYYY-MM-DD key. */
export const keyToDate = (key) => new Date(`${key}T00:00:00`);
export const startOfDay = (key) => new Date(`${key}T00:00:00`);
export const endOfDay = (key) => new Date(`${key}T23:59:59.999`);

export function addDays(key, n) {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function eachDay(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export const dayOfWeek = (key) => new Date(`${key}T12:00:00`).getDay();

export function monthRange(month /* YYYY-MM */) {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}

export const currentMonth = () => dateKey().slice(0, 7);

export const isDateKey = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const isMonth = (s) => typeof s === 'string' && /^\d{4}-\d{2}$/.test(s);

export const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
export const hours = (mins) => round1((mins || 0) / 60);
