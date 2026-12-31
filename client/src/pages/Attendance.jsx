import { useEffect, useState } from 'react';
import { CalendarDays, Clock, History, LogOut, Pencil, Plus, Radio, Timer, UserCheck, UserX, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi, useTick } from '../hooks/useApi';
import { useDepartments, useDirectory, userOptions } from '../hooks/useLookups';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Table, Select, StatCard, StatGrid, StatusBadge, Tabs, Textarea, UserCell, cx } from '../components/ui';
import CheckInPanel from '../components/CheckInPanel';
import AttendanceCalendar from '../components/AttendanceCalendar';
import CheckOutModal from '../components/CheckOutModal';
import DayShiftModal from '../components/DayShiftModal';
import { dateKey, fmtDate, fmtDateTime, fmtHHMM, fmtMinutes, fmtTime, monthKey, fmtLate } from '../lib/format';
import { STATUS_LABEL } from '../lib/constants';

export default function Attendance() {
  const { isStaff, isAdmin } = useAuth();
  const [tab, setTab] = useState(isStaff ? 'live' : 'mine');
  const tabs = isStaff
    ? [
        { value: 'live', label: 'Live today' },
        { value: 'records', label: 'Records' },
        { value: 'calendar', label: 'Employee calendar' },
        ...(isAdmin ? [] : [{ value: 'mine', label: 'My attendance' }]),
      ]
    : [{ value: 'mine', label: 'My attendance' }];

  return (
    <div>
      <PageHeader title="Attendance" subtitle={isStaff ? 'Real-time attendance, working hours and corrections' : 'Check in, take breaks and track your working hours'} />
      {tabs.length > 1 && (
        <div className="mb-6">
          <Tabs tabs={tabs} value={tab} onChange={setTab} />
        </div>
      )}
      {tab === 'live' && <LiveBoard />}
      {tab === 'records' && <Records />}
      {tab === 'calendar' && <EmployeeCalendar />}
      {tab === 'mine' && <MyAttendance />}
    </div>
  );
}

/* ------------------------------- Employee -------------------------------- */
function MyAttendance() {
  const { user, isStaff } = useAuth();
  const [changing, setChanging] = useState(false);
  const [closing, setClosing] = useState(false); // checking out someone who forgot
  const [month, setMonth] = useState(monthKey());
  const { data, loading } = useApi('/attendance/calendar', { params: { month }, topics: ['attendance', 'leaves', 'calendar'] });
  const s = data?.summary || {};
  const history = (data?.days || []).filter((d) => d.record).reverse();

  return (
    <div className="space-y-6">
      {!isStaff && user.canSetTimes && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon={LogOut} onClick={() => setClosing(true)}>Check out someone</Button>
          <Button variant="secondary" icon={Timer} onClick={() => setChanging(true)}>Half day / change time</Button>
          <CheckOutModal open={closing} onClose={() => setClosing(false)} />
          <DayShiftModal open={changing} everyone onClose={() => setChanging(false)} />
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <CheckInPanel />
        <Card className="p-5 lg:col-span-2">{loading && !data ? <PageLoader /> : <AttendanceCalendar month={month} onMonth={setMonth} days={data?.days} />}</Card>
      </div>
      <StatGrid className="grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Present" value={s.present ?? 0} icon={UserCheck} tone="green" />
        <StatCard label="Late" value={s.late ?? 0} icon={Clock} tone="amber" />
        <StatCard label="Half days" value={s.halfDay ?? 0} icon={Timer} tone="orange" />
        <StatCard label="Absent" value={s.absent ?? 0} icon={UserX} tone="red" />
        <StatCard label="Hours worked" value={fmtMinutes(s.workedMinutes)} icon={Zap} tone="blue" />
        <StatCard label="Overtime" value={fmtMinutes(s.overtimeMinutes)} icon={History} tone="violet" />
      </StatGrid>
      <Card>
        <CardHeader icon={History} title="Attendance history" subtitle="Records are created automatically from your check-ins. Only an admin can correct them." />
        <HistoryTable rows={history.map((d) => ({ ...d.record, dayStatus: d.status }))} />
      </Card>
    </div>
  );
}

function HistoryTable({ rows, showUser, onEdit }) {
  if (!rows.length) return <EmptyState compact icon={CalendarDays} title="No attendance records" />;
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <Table>
        <thead>
          <tr>
            <th>Date</th>
            {showUser && <th>Employee</th>}
            <th>Expected</th>
            <th>Check in</th>
            <th>Check out</th>
            <th className="text-right">Late</th>
            <th className="text-right">Early</th>
            <th className="text-right">Breaks</th>
            <th className="text-right">Worked</th>
            <th className="text-right">Overtime</th>
            <th>Status</th>
            {onEdit && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r._id}>
              <td className="whitespace-nowrap font-bold">{fmtDate(r.date, 'EEE, dd MMM')}</td>
              {showUser && <td><UserCell user={r.user} sub={r.user?.department?.name} /></td>}
              <td className="whitespace-nowrap text-muted">{fmtHHMM(r.expectedIn)} – {fmtHHMM(r.expectedOut)}</td>
              <td className="whitespace-nowrap tabular">{fmtTime(r.checkIn)}</td>
              <td className="whitespace-nowrap tabular">{r.checkOut ? fmtTime(r.checkOut) : r.checkIn ? (r.date === dateKey() ? <Badge tone="green">Working</Badge> : <Badge tone="red">Missing</Badge>) : '—'}</td>
              <td className={cx('text-right tabular whitespace-nowrap', r.lateMinutes > 10 && 'font-bold text-amber-700')}>{r.lateMinutes ? fmtLate(r.lateMinutes) : '—'}</td>
              <td className={cx('text-right tabular whitespace-nowrap', r.earlyMinutes > 0 && 'text-orange-700')}>{r.earlyMinutes ? fmtLate(r.earlyMinutes) : '—'}</td>
              <td className="text-right whitespace-nowrap text-muted tabular">{r.breakMinutes ? fmtMinutes(r.breakMinutes) : '—'}</td>
              <td className="text-right font-bold whitespace-nowrap tabular">{r.workedMinutes ? fmtMinutes(r.workedMinutes) : '—'}</td>
              <td className="text-right whitespace-nowrap tabular">{r.overtimeMinutes ? <span className="text-violet-700">{fmtMinutes(r.overtimeMinutes)}</span> : '—'}</td>
              <td>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={r.status} />
                  {r.corrections?.length > 0 && <Badge tone="slate" className="cursor-help" >Edited</Badge>}
                </div>
              </td>
              {onEdit && (
                <td className="text-right">
                  <Button size="sm" variant="ghost" icon={Pencil} onClick={() => onEdit(r)}>Correct</Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

/* --------------------------------- Staff --------------------------------- */
const minuteOf = (d) => { const t = new Date(d); return t.getHours() * 60 + t.getMinutes(); };
const hhmm = (s) => (s ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3)) : null);

/** Shared time axis for everyone on the board, rounded out to whole hours. */
function railScale(rows) {
  const t = rows.flatMap((r) => [hhmm(r.schedule?.start), hhmm(r.schedule?.end), r.record?.checkIn && minuteOf(r.record.checkIn), r.record?.checkOut && minuteOf(r.record.checkOut)]).filter((v) => typeof v === 'number');
  const lo = Math.floor((t.length ? Math.min(...t) : 540) / 60) * 60;
  const hi = Math.min(1440, Math.max(lo + 120, Math.ceil((t.length ? Math.max(...t) : 1080) / 60) * 60));
  return { lo, hi, pct: (m) => Math.max(0, Math.min(100, ((m - lo) / (hi - lo)) * 100)) };
}

function RailTicks({ scale }) {
  const span = (scale.hi - scale.lo) / 60;
  const step = Math.max(1, Math.ceil(span / 4));
  const ticks = [];
  for (let h = scale.lo / 60; h < scale.hi / 60; h += step) ticks.push(h);
  return (
    <span className="relative block h-4">
      {ticks.map((h) => <span key={h} className="absolute text-[11.5px] tabular" style={{ left: `${scale.pct(h * 60)}%` }}>{((h + 11) % 12) + 1} {h % 24 >= 12 ? 'PM' : 'AM'}</span>)}
    </span>
  );
}

/** Scheduled window (pale), time at work (solid) and breaks (amber) on one line. */
function ShiftRail({ row, scale }) {
  useTick(60000);
  const { schedule, record } = row;
  const now = minuteOf(new Date());
  const span = (a, b) => ({ left: `${scale.pct(a)}%`, width: `${Math.max(0, scale.pct(b) - scale.pct(a))}%` });
  const s = hhmm(schedule?.start);
  const e = hhmm(schedule?.end);
  const start = record?.checkIn ? minuteOf(record.checkIn) : null;
  const end = record?.checkOut ? minuteOf(record.checkOut) : now;
  const label = record?.checkIn ? `In ${fmtTime(record.checkIn)}, ${record.checkOut ? `out ${fmtTime(record.checkOut)}` : 'still here'}` : 'No check-in today';
  return (
    <div className="relative h-7" role="img" aria-label={label} title={label}>
      {s !== null && e !== null && <span className="absolute top-2 h-3 rounded-[3px] bg-brand-100" style={span(s, e)} />}
      {start !== null && <span className={cx('absolute top-2 h-3 rounded-[3px]', record.checkOut ? 'bg-brand-300' : 'bg-brand-500')} style={span(start, Math.max(start, end))} />}
      {(record?.breaks || []).map((b, i) => <span key={i} className="absolute top-2 h-3 min-w-[4px] bg-amber-400 ring-2 ring-surface" style={span(minuteOf(b.start), b.end ? minuteOf(b.end) : now)} />)}
      {now >= scale.lo && now <= scale.hi && <span className="absolute inset-y-0 w-px bg-ink/45" style={{ left: `${scale.pct(now)}%` }} />}
    </div>
  );
}

const isLate = (rec) => !!rec?.checkIn && (rec.status === 'late' || (rec.halfDay && rec.lateMinutes > 10));

function LiveBoard() {
  const { isAdmin, user } = useAuth();
  const mayChange = isAdmin || !!user.canSetTimes;
  const [department, setDepartment] = useState('');
  const { data: depts } = useDepartments();
  const { data, loading, error, reload } = useApi('/attendance/live', { params: { department: department || undefined }, topics: ['attendance', 'users', 'leaves'] });
  const [filter, setFilter] = useState('all');
  const [closing, setClosing] = useState(false); // checking out someone who forgot
  const [changing, setChanging] = useState(null); // {} or { user } while the one-day time window is open

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const rows = data.rows;
  const count = (s) => rows.filter((r) => s.includes(r.state)).length;
  const groups = {
    all: rows,
    working: rows.filter((r) => ['working', 'on-break'].includes(r.state)),
    out: rows.filter((r) => r.state === 'checked-out'),
    missing: rows.filter((r) => ['absent', 'not-checked-in'].includes(r.state)),
    off: rows.filter((r) => ['on-leave', 'weekly-off', 'holiday', 'not-started'].includes(r.state)),
  };

  const scale = railScale(rows);

  return (
    <div className="space-y-6">
      <StatGrid className="grid-cols-2 md:grid-cols-5">
        <StatCard label="Working now" value={count(['working'])} icon={Zap} tone="green" />
        <StatCard label="On break" value={count(['on-break'])} icon={Clock} tone="amber" />
        <StatCard label="Checked out" value={count(['checked-out'])} icon={UserCheck} tone="slate" />
        <StatCard label="Absent / not in" value={count(['absent', 'not-checked-in'])} icon={UserX} tone="red" />
        <StatCard label="Late today" value={rows.filter((r) => isLate(r.record)).length} icon={Timer} tone="orange" />
      </StatGrid>
      <Card>
        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <h2 className="flex items-center gap-2.5 text-[17px] font-bold tracking-[-0.025em]"><Radio className="size-[18px] text-emerald-600" /> {fmtDate(data.date, 'EEEE, dd MMMM')}</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {mayChange && <Button variant="secondary" icon={LogOut} onClick={() => setClosing(true)}>Check out someone</Button>}
            {mayChange && <Button variant="secondary" icon={Timer} onClick={() => setChanging({})}>Half day / change time</Button>}
            <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-44" options={[{ value: 'all', label: `Everyone (${rows.length})` }, { value: 'working', label: `Working (${groups.working.length})` }, { value: 'out', label: `Checked out (${groups.out.length})` }, { value: 'missing', label: `Not in (${groups.missing.length})` }, { value: 'off', label: `Off / leave (${groups.off.length})` }]} />
            {isAdmin && <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-44" placeholder="All departments" options={depts.map((d) => ({ value: d._id, label: d.name }))} />}
          </div>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <Table className="[&_td]:px-3 [&_th]:px-3 [&_td:first-child]:pl-5 [&_th:first-child]:pl-5">
            <thead>
              <tr><th>Employee</th><th>Status</th><th className="min-w-[150px]"><RailTicks scale={scale} /></th><th>Expected in</th><th>Actual in</th><th>Expected out</th><th>Actual out</th><th className="text-right">Late</th><th className="text-right">Breaks</th><th className="text-right">Worked</th></tr>
            </thead>
            <tbody>
              {groups[filter].map((r) => (
                <tr key={r.user._id}>
                  <td><UserCell user={r.user} sub={`${r.user.employeeId || ''} · ${r.user.department?.name || ''}`} /></td>
                  <td><StatusBadge status={r.state} /></td>
                  <td><ShiftRail row={r} scale={scale} /></td>
                  <td className="whitespace-nowrap text-muted tabular">
                    {mayChange ? <button type="button" title="Change the time for one day" onClick={() => setChanging({ user: r.user._id })} className="underline decoration-dotted underline-offset-4 hover:text-brand-700">{fmtHHMM(r.schedule?.start)}</button> : fmtHHMM(r.schedule?.start)}
                    {r.schedule?.oneDay && <span className="block text-[11.5px] font-bold text-brand-700">{r.schedule.halfDay ? 'Half day' : 'Today only'}</span>}
                  </td>
                  <td className="whitespace-nowrap tabular">{r.record?.checkIn ? fmtTime(r.record.checkIn) : '—'}</td>
                  <td className="whitespace-nowrap text-muted tabular">{fmtHHMM(r.schedule?.end)}</td>
                  <td className="whitespace-nowrap tabular">{r.record?.checkOut ? fmtTime(r.record.checkOut) : '—'}</td>
                  <td className={cx('text-right tabular whitespace-nowrap', isLate(r.record) && 'font-bold text-amber-700')}>{r.record?.lateMinutes ? fmtLate(r.record.lateMinutes) : '—'}</td>
                  <td className="text-right text-muted tabular">{r.record?.breaks?.length ? `${r.record.breaks.length}×` : '—'}</td>
                  <td className="text-right font-bold whitespace-nowrap tabular">{r.workedMinutes ? fmtMinutes(r.workedMinutes) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          {!groups[filter].length && <EmptyState compact title="No one in this group" />}
        </div>
      </Card>
      {mayChange && <CheckOutModal open={closing} onClose={() => setClosing(false)} onSaved={() => reload(true)} />}
      {mayChange && <DayShiftModal open={!!changing} userId={changing?.user} onClose={() => setChanging(null)} onSaved={() => reload(true)} />}
    </div>
  );
}

function Records() {
  const { isAdmin } = useAuth();
  const today = dateKey();
  const [from, setFrom] = useState(`${today.slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [user, setUser] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const { data: users } = useDirectory();
  const { data, loading, error, reload } = useApi('/attendance', { params: { from, to, user: user || undefined, status: status || undefined }, topics: ['attendance'] });

  return (
    <Card>
      <div className="flex flex-wrap items-end gap-3 border-b border-line px-5 py-4">
        <Field label="From"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="Employee" className="w-52"><Select value={user} onChange={(e) => setUser(e.target.value)} placeholder="All employees" options={userOptions(users)} /></Field>
        <Field label="Status" className="w-40"><Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Any status" options={['present', 'late', 'half-day', 'absent', 'leave', 'holiday'].map((s) => ({ value: s, label: STATUS_LABEL[s] }))} /></Field>
        {isAdmin && <Button className="ml-auto" variant="secondary" icon={Plus} onClick={() => setAdding(true)}>Add / mark day</Button>}
      </div>
      {loading && !data ? <PageLoader /> : error ? <ErrorState message={error} onRetry={reload} /> : <HistoryTable rows={data} showUser onEdit={isAdmin ? setEditing : undefined} />}
      {isAdmin && <CorrectionModal record={editing} onClose={() => setEditing(null)} />}
      {isAdmin && <CorrectionModal manual open={adding} onClose={() => setAdding(false)} />}
    </Card>
  );
}

const timeOf = (d) => (d ? new Date(d).toTimeString().slice(0, 5) : '');

function CorrectionModal({ record, manual, open, onClose }) {
  const isOpen = manual ? open : !!record;
  const { data: users } = useDirectory();
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const key = record?._id || (open ? 'new' : '');
  useEffect(() => {
    if (!isOpen) return;
    setForm(record ? { checkIn: timeOf(record.checkIn), checkOut: timeOf(record.checkOut), status: record.statusLocked ? record.status : '', note: record.note || '', reason: '' } : { user: '', date: dateKey(), checkIn: '', checkOut: '', status: '', reason: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { checkIn: form.checkIn || null, checkOut: form.checkOut || null, status: form.status || undefined, note: form.note, reason: form.reason };
      if (manual) await api.post('/attendance/manual', { ...body, user: form.user, date: form.date });
      else await api.put(`/attendance/${record._id}`, body);
      toast.success('Attendance updated · logged in audit trail');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      title={manual ? 'Add or mark attendance' : 'Correct attendance'}
      subtitle={record ? `${record.user?.name} · ${fmtDate(record.date, 'EEEE, dd MMM yyyy')}` : 'For a missed check-in, leave, holiday or absence'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="corr-form" loading={busy}>Save correction</Button></>}
    >
      <form id="corr-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {manual && (
          <>
            <Field label="Employee" required><Select value={form.user || ''} onChange={set('user')} required placeholder="Select employee" options={userOptions(users)} /></Field>
            <Field label="Date" required><Input type="date" value={form.date || ''} max={dateKey()} onChange={set('date')} required /></Field>
          </>
        )}
        <Field label="Check-in time"><Input type="time" value={form.checkIn || ''} onChange={set('checkIn')} /></Field>
        <Field label="Check-out time"><Input type="time" value={form.checkOut || ''} onChange={set('checkOut')} /></Field>
        <Field label="Override status" hint="Leave empty to calculate automatically from times" className="sm:col-span-2">
          <Select value={form.status || ''} onChange={set('status')} placeholder="Automatic" options={['present', 'late', 'half-day', 'absent', 'leave', 'holiday'].map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        </Field>
        <Field label="Reason for correction" required className="sm:col-span-2" hint="Saved permanently in the audit log and shared with the employee.">
          <Textarea rows={2} value={form.reason || ''} onChange={set('reason')} required minLength={3} placeholder="e.g. Forgot to check out – confirmed with team leader" />
        </Field>
      </form>
      {record?.corrections?.length > 0 && (
        <div className="mt-5 border-t border-line pt-4">
          <h4 className="mb-2 text-[12.5px] font-bold text-gray-700">Audit trail</h4>
          <ul className="space-y-2 text-[12.5px]">
            {record.corrections.map((c) => (
              <li key={c._id} className="well px-3 py-2">
                <span className="font-bold">{c.by?.name || 'Admin'}</span> · {fmtDateTime(c.at)}
                <div className="text-gray-600">{c.reason}</div>
                <div className="text-[12px] text-muted">
                  {timeOf(c.before?.checkIn) || '—'}–{timeOf(c.before?.checkOut) || '—'} ({c.before?.status}) → {timeOf(c.after?.checkIn) || '—'}–{timeOf(c.after?.checkOut) || '—'} ({c.after?.status})
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}

function EmployeeCalendar() {
  const { data: users } = useDirectory();
  const [user, setUser] = useState('');
  const [month, setMonth] = useState(monthKey());
  const options = userOptions(users);
  const selected = user || options[0]?.value;
  const { data, loading } = useApi(selected ? '/attendance/calendar' : null, { params: { user: selected, month }, topics: ['attendance', 'leaves', 'calendar'] });
  const s = data?.summary || {};
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="p-5 lg:col-span-2">
        <div className="mb-4 w-64"><Select value={selected || ''} onChange={(e) => setUser(e.target.value)} options={options} /></div>
        {loading && !data ? <PageLoader /> : <AttendanceCalendar month={month} onMonth={setMonth} days={data?.days} />}
      </Card>
      <Card className="p-5">
        <h3 className="text-[19px] font-bold tracking-[-0.03em]">{data?.user?.name}</h3>
        <p className="text-[12.5px] text-muted">{data?.user?.designation} · Shift {fmtHHMM(data?.user?.schedule?.start)} – {fmtHHMM(data?.user?.schedule?.end)}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3">
          {[
            ['Attendance', `${s.attendanceRate ?? 0}%`], ['Working days', s.workingDays ?? 0], ['Present', s.present ?? 0], ['Late', s.late ?? 0],
            ['Half days', s.halfDay ?? 0], ['Absent', s.absent ?? 0], ['Leave', s.leave ?? 0], ['Holidays', s.holiday ?? 0],
            ['Hours', fmtMinutes(s.workedMinutes)], ['Overtime', fmtMinutes(s.overtimeMinutes)], ['Late time', fmtLate(s.lateMinutes)], ['Missing check-outs', s.missingCheckout ?? 0],
          ].map(([k, v]) => (
            <div key={k} className="well px-3.5 py-3">
              <dt className="text-[12px] font-semibold text-muted">{k}</dt>
              <dd className="figure mt-1 text-[20px] leading-none">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
