import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday, differenceInCalendarDays } from 'date-fns';

export const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (d = new Date()) => dateKey(d).slice(0, 7);
export const keyToDate = (k) => new Date(`${k}T12:00:00`);

export const fmtDate = (d, f = 'dd MMM yyyy') => (d ? format(typeof d === 'string' && d.length === 10 ? keyToDate(d) : new Date(d), f) : '—');
export const fmtTime = (d) => (d ? format(new Date(d), 'hh:mm a') : '—');
export const fmtDateTime = (d) => (d ? format(new Date(d), 'dd MMM, hh:mm a') : '—');
export const ago = (d) => (d ? `${formatDistanceToNowStrict(new Date(d))} ago` : '');

/** "12:00" → "12:00 PM" */
export function fmtHHMM(s) {
  if (!s) return '—';
  const [h, m] = s.split(':').map(Number);
  return `${pad(((h + 11) % 12) + 1)}:${pad(m)} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function fmtMinutes(mins) {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${pad(m % 60)}m` : `${m}m`;
}

/** Late time in words: 78 → "1h 18 min", 15 → "15 min" */
export function fmtLate(mins) {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  return [h && `${h}h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' ');
}

/** Saved messages, also older ones: 2027-02-01 → 1 Feb 2027, and 78 min → 1h 18 min */
export function readable(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/\b\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, (k) => fmtDate(k, 'd MMM yyyy'))
    .replace(/(\d{4}) → (\d{1,2} [A-Z][a-z]{2} \d{4})/g, '$1 to $2')
    .replace(/\b(\d{2,4}) min\b/g, (all, m) => (Number(m) >= 60 ? fmtLate(m) : all));
}

export function relDay(d) {
  if (!d) return '—';
  const date = new Date(d);
  if (isToday(date)) return 'Today';
  if (isTomorrow(date)) return 'Tomorrow';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'dd MMM');
}

export function dueInfo(deadline, status) {
  if (!deadline) return { label: 'No deadline', tone: 'muted' };
  const days = differenceInCalendarDays(new Date(deadline), new Date());
  if (status === 'Completed') return { label: fmtDate(deadline, 'dd MMM'), tone: 'muted' };
  if (days < 0) return { label: `${-days}d overdue`, tone: 'danger' };
  if (days === 0) return { label: 'Due today', tone: 'warn' };
  if (days === 1) return { label: 'Due tomorrow', tone: 'warn' };
  return { label: `Due ${format(new Date(deadline), 'dd MMM')}`, tone: days <= 3 ? 'warn' : 'muted' };
}

export const toInputDate = (d) => (d ? dateKey(new Date(d)) : '');
export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
export const fileSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`);
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
