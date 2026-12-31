import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { userOptions } from '../hooks/useLookups';
import { dateKey, fmtDate, fmtHHMM } from '../lib/format';
import { Avatar, Button, Field, Input, Modal, Segmented, Select, cx } from './ui';

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Middle of the shift, on a half hour. */
const middle = (s) => toTime(Math.round((toMin(s.start) + toMin(s.end)) / 60) * 30);

/**
 * Other times on one day, for one person or one check-out time for everyone.
 * The regular shift applies again on every other day. For admins and people with `canSetTimes`.
 */
export default function DayShiftModal({ open, userId, everyone, onClose, onSaved }) {
  const { user: me, isAdmin } = useAuth();
  const { data: people } = useApi(open ? '/attendance/shift-people' : null, { topics: ['users'], initial: [] });
  const { data: planned, reload } = useApi(open ? '/attendance/day-shifts' : null, { topics: ['attendance'], initial: [] });
  const [all, setAll] = useState(false);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (!open) return;
    setAll(!userId && !!everyone);
    setForm({ user: userId || '', date: dateKey(), start: '', end: '', out: '', halfDay: true, note: '' });
  }, [open, userId, everyone]);

  const person = people.find((u) => u._id === form.user);
  const regular = person?.schedule?.start && person?.schedule?.end ? person.schedule : null;
  const onDay = planned.filter((p) => p.date === form.date);
  const existing = onDay.find((p) => p.user?._id === form.user);

  // Start from what is already set for that day, otherwise from the first half of the regular shift.
  useEffect(() => {
    if (!open || all || !form.user) return;
    if (existing) setForm((f) => ({ ...f, start: existing.start, end: existing.end, halfDay: existing.halfDay, note: existing.note || '' }));
    else if (regular) setForm((f) => ({ ...f, start: regular.start, end: middle(regular), halfDay: true, note: '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, all, form.user, form.date, existing?._id, !!regular]);

  const halves = regular ? [
    { label: 'First half', start: regular.start, end: middle(regular) },
    { label: 'Second half', start: middle(regular), end: regular.end },
  ] : [];

  // What the time for everyone means for each person.
  const preview = people.map((u) => {
    const mine = onDay.find((p) => p.user?._id === u._id);
    const start = mine?.start || u.schedule?.start || '';
    const late = !!form.out && form.out <= start;
    const earlier = !!form.out && !!mine && !mine.everyone && mine.end <= form.out;
    return { u, start, late, end: earlier ? mine.end : form.out };
  });

  const run = async (work, done) => {
    setBusy(true);
    try {
      const { data } = await work();
      done(data);
      reload(true);
      onSaved?.();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const day = fmtDate(form.date, 'd MMM');
    if (all) {
      run(() => api.put('/attendance/day-shifts/everyone', { date: form.date, end: form.out, halfDay: form.halfDay, note: form.note }), (r) => {
        toast.success(`Check-out at ${fmtHHMM(form.out)} on ${day} for ${r.changed} people${r.skipped.length ? `. Not changed: ${r.skipped.join(', ')}` : ''}`);
        onClose();
      });
      return;
    }
    if (form.end <= form.start) return toast.error('The end time must be after the start time');
    const { user, date, start, end, halfDay, note } = form;
    run(() => api.put('/attendance/day-shifts', { user, date, start, end, halfDay, note }), () => {
      toast.success(`Time changed for ${day} only`);
      onClose();
    });
  };

  const remove = (path) => run(() => api.delete(path), () => toast.success('Regular time applies again'));

  const groups = [...new Set(planned.filter((p) => p.everyone).map((p) => p.date))].map((date) => ({ date, list: planned.filter((p) => p.everyone && p.date === date) }));
  const singles = planned.filter((p) => !p.everyone);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Half day / change time"
      subtitle="For the chosen day only. The next day the regular time applies again."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="day-shift-form" loading={busy}>{all ? 'Save for everyone' : 'Save for this day'}</Button></>}
    >
      <div className="mb-5">
        <Segmented value={all ? 'all' : 'one'} onChange={(v) => setAll(v === 'all')} options={[{ value: 'one', label: 'One person' }, { value: 'all', label: 'Everyone' }]} />
      </div>
      <form id="day-shift-form" onSubmit={submit} className="grid grid-cols-2 gap-4">
        {!all && <Field label="Employee" required className="max-sm:col-span-2"><Select value={form.user || ''} onChange={set('user')} required placeholder="Select employee" options={userOptions(people.filter((u) => isAdmin || u._id !== me._id))} /></Field>}
        <Field label="Date" required hint={form.date ? fmtDate(form.date, 'EEEE, d MMMM yyyy') : undefined} className="max-sm:col-span-2"><Input type="date" value={form.date || ''} min={dateKey()} onChange={set('date')} required /></Field>
        {all && <Field label="Check-out time for everyone" required className="max-sm:col-span-2"><Input type="time" value={form.out || ''} onChange={set('out')} required /></Field>}
        {!all && regular && (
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
        {!all && (
          <>
            <Field label="Start time" required><Input type="time" value={form.start || ''} onChange={set('start')} required /></Field>
            <Field label="End time" required><Input type="time" value={form.end || ''} onChange={set('end')} required /></Field>
          </>
        )}
        {all && form.out && (
          <ul className="col-span-2 well grid gap-x-6 gap-y-1.5 px-4 py-3 text-[12.5px] sm:grid-cols-2" aria-label="New times">
            {preview.map(({ u, start, late, end }) => (
              <li key={u._id} className="flex justify-between gap-3">
                <span className="truncate font-bold text-ink">{u.name}</span>
                <span className={cx('shrink-0 tabular', late ? 'font-semibold text-amber-700' : 'text-muted')}>{late ? `Starts ${fmtHHMM(start)}, no change` : `${fmtHHMM(start)} to ${fmtHHMM(end)}`}</span>
              </li>
            ))}
          </ul>
        )}
        <label className="col-span-2 flex items-center gap-2.5 text-[14px] font-semibold">
          <input type="checkbox" checked={!!form.halfDay} onChange={(e) => setForm((f) => ({ ...f, halfDay: e.target.checked }))} className="size-4" />
          Count this day as a half day
        </label>
        <Field label="Note" className="col-span-2"><Input value={form.note || ''} onChange={set('note')} maxLength={200} placeholder="Optional" /></Field>
      </form>
      {planned.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h4 className="mb-2 text-[13px] font-bold">Changed days</h4>
          <ul className="space-y-2">
            {groups.map(({ date, list }) => (
              <li key={date} className="well flex items-center gap-3 px-3 py-2 text-[13px]">
                <span className="min-w-0 flex-1"><span className="font-bold">Everyone</span>, {fmtDate(date, 'd MMM')}<span className="block text-[12px] text-muted">Check-out at {fmtHHMM(list[0].end)}{list[0].halfDay ? ', half day' : ''} ({list.length} people)</span></span>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(`/attendance/day-shifts/everyone/${date}`)}>Remove for everyone</Button>
              </li>
            ))}
            {singles.map((p) => (
              <li key={p._id} className="well flex items-center gap-3 px-3 py-2 text-[13px]">
                <Avatar user={p.user} size={26} />
                <span className="min-w-0 flex-1"><span className="font-bold">{p.user?.name}</span>, {fmtDate(p.date, 'd MMM')}<span className="block text-[12px] text-muted">{fmtHHMM(p.start)} to {fmtHHMM(p.end)}{p.halfDay ? ', half day' : ''}</span></span>
                {(isAdmin || p.user?._id !== me._id) && <Button size="sm" variant="ghost" disabled={busy} onClick={() => remove(`/attendance/day-shifts/${p._id}`)}>Remove</Button>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
