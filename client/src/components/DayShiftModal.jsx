import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useApi } from '../hooks/useApi';
import { userOptions } from '../hooks/useLookups';
import { dateKey, fmtDate, fmtHHMM } from '../lib/format';
import { Avatar, Button, Field, Input, Modal, Select, cx } from './ui';

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Middle of the shift, on a half hour. */
const middle = (s) => toTime(Math.round((toMin(s.start) + toMin(s.end)) / 60) * 30);

/** Admin: other times for one person on one day. The regular shift applies again on every other day. */
export default function DayShiftModal({ open, userId, onClose, onSaved }) {
  const { data: users } = useApi(open ? '/users' : null, { topics: ['users'], initial: [] });
  const { data: planned, reload } = useApi(open ? '/attendance/day-shifts' : null, { topics: ['attendance'], initial: [] });
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const person = (users || []).find((u) => u._id === form.user);
  const regular = person?.schedule?.start && person?.schedule?.end ? person.schedule : null;
  const existing = (planned || []).find((p) => p.user?._id === form.user && p.date === form.date);

  useEffect(() => {
    if (open) setForm({ user: userId || '', date: dateKey(), start: '', end: '', halfDay: true, note: '' });
  }, [open, userId]);

  // Start from what is already set for that day, otherwise from the first half of the regular shift.
  useEffect(() => {
    if (!open || !form.user) return;
    if (existing) setForm((f) => ({ ...f, start: existing.start, end: existing.end, halfDay: existing.halfDay, note: existing.note || '' }));
    else if (regular) setForm((f) => ({ ...f, start: regular.start, end: middle(regular), halfDay: true, note: '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, form.user, form.date, existing?._id, !!regular]);

  const halves = regular ? [
    { label: 'First half', start: regular.start, end: middle(regular) },
    { label: 'Second half', start: middle(regular), end: regular.end },
  ] : [];

  const submit = async (e) => {
    e.preventDefault();
    if (form.end <= form.start) return toast.error('The end time must be after the start time');
    setBusy(true);
    try {
      await api.put('/attendance/day-shifts', form);
      toast.success(`Time changed for ${fmtDate(form.date, 'd MMM')} only`);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (p) => {
    setBusy(true);
    try {
      await api.delete(`/attendance/day-shifts/${p._id}`);
      toast.success('Regular time applies again');
      reload(true);
      onSaved?.();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Half day / change time"
      subtitle="For the chosen day only. The next day the regular time applies again."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="day-shift-form" loading={busy}>Save for this day</Button></>}
    >
      <form id="day-shift-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        <Field label="Employee" required className="max-sm:col-span-2"><Select value={form.user || ''} onChange={set('user')} required placeholder="Select employee" options={userOptions(users)} /></Field>
        <Field label="Date" required hint={form.date ? fmtDate(form.date, 'EEEE, d MMMM yyyy') : undefined} className="max-sm:col-span-2"><Input type="date" value={form.date || ''} min={dateKey()} onChange={set('date')} required /></Field>
        {regular && (
          <div className="col-span-2">
            <p className="mb-2 text-[12.5px] text-muted">Regular time: {fmtHHMM(regular.start)} to {fmtHHMM(regular.end)}</p>
            <div className="grid grid-cols-2 gap-2">
              {halves.map((h) => {
                const on = form.start === h.start && form.end === h.end;
                return (
                  <button key={h.label} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, start: h.start, end: h.end, halfDay: true }))} className={cx('min-h-11 rounded-md border px-3 py-2 text-left', on ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-300')}>
                    <span className="block text-[13px] font-bold text-ink">{h.label}</span>
                    <span className="block text-[12px] text-muted">{fmtHHMM(h.start)} to {fmtHHMM(h.end)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <Field label="Start time" required><Input type="time" value={form.start || ''} onChange={set('start')} required /></Field>
        <Field label="End time" required><Input type="time" value={form.end || ''} onChange={set('end')} required /></Field>
        <label className="col-span-2 flex items-center gap-2.5 text-[14px] font-semibold">
          <input type="checkbox" checked={!!form.halfDay} onChange={(e) => setForm((f) => ({ ...f, halfDay: e.target.checked }))} className="size-4" />
          Count this day as a half day
        </label>
        <Field label="Note" className="col-span-2"><Input value={form.note || ''} onChange={set('note')} maxLength={200} placeholder="Optional" /></Field>
      </form>
      {planned?.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h4 className="mb-2 text-[13px] font-bold">Changed days</h4>
          <ul className="space-y-2">
            {planned.map((p) => (
              <li key={p._id} className="well flex items-center gap-3 px-3 py-2 text-[13px]">
                <Avatar user={p.user} size={26} />
                <span className="min-w-0 flex-1"><span className="font-bold">{p.user?.name}</span>, {fmtDate(p.date, 'd MMM')}<span className="block text-[12px] text-muted">{fmtHHMM(p.start)} to {fmtHHMM(p.end)}{p.halfDay ? ', half day' : ''}</span></span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(p)}>Remove</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
