import { useEffect, useState } from 'react';
import { CalendarDays, Clock, History, Pencil, Plus, Radio, Timer, UserCheck, UserX, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDepartments, useDirectory, userOptions } from '../hooks/useLookups';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Select, StatCard, StatusBadge, Tabs, Textarea, UserCell, cx } from '../components/ui';
import CheckInPanel from '../components/CheckInPanel';
import AttendanceCalendar from '../components/AttendanceCalendar';
import { dateKey, fmtDate, fmtDateTime, fmtHHMM, fmtMinutes, fmtTime, monthKey } from '../lib/format';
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
  const [month, setMonth] = useState(monthKey());
  const { data, loading } = useApi('/attendance/calendar', { params: { month }, topics: ['attendance', 'leaves', 'calendar'] });
  const s = data?.summary || {};
  const history = (data?.days || []).filter((d) => d.record).reverse();

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <CheckInPanel />
        <Card className="p-5 lg:col-span-2">{loading && !data ? <PageLoader /> : <AttendanceCalendar month={month} onMonth={setMonth} days={data?.days} />}</Card>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Present" value={s.present ?? 0} icon={UserCheck} tone="green" />
        <StatCard label="Late" value={s.late ?? 0} icon={Clock} tone="amber" />
        <StatCard label="Half days" value={s.halfDay ?? 0} icon={Timer} tone="orange" />
        <StatCard label="Absent" value={s.absent ?? 0} icon={UserX} tone="red" />
        <StatCard label="Hours worked" value={fmtMinutes(s.workedMinutes)} icon={Zap} tone="blue" />
        <StatCard label="Overtime" value={fmtMinutes(s.overtimeMinutes)} icon={History} tone="violet" />
      </div>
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
      <table className="table">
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
              <td className="whitespace-nowrap font-medium">{fmtDate(r.date, 'EEE, dd MMM')}</td>
              {showUser && <td><UserCell user={r.user} sub={r.user?.department?.name} /></td>}
              <td className="whitespace-nowrap text-muted">{fmtHHMM(r.expectedIn)} – {fmtHHMM(r.expectedOut)}</td>
              <td className="tabular">{fmtTime(r.checkIn)}</td>
              <td className="tabular">{r.checkOut ? fmtTime(r.checkOut) : r.checkIn ? (r.date === dateKey() ? <Badge tone="green">Working</Badge> : <Badge tone="red">Missing</Badge>) : '—'}</td>
              <td className={cx('text-right tabular', r.lateMinutes > 10 && 'font-medium text-amber-700')}>{r.lateMinutes ? `${r.lateMinutes}m` : '—'}</td>
              <td className={cx('text-right tabular', r.earlyMinutes > 0 && 'text-orange-700')}>{r.earlyMinutes ? `${r.earlyMinutes}m` : '—'}</td>
              <td className="text-right text-muted tabular">{r.breakMinutes ? fmtMinutes(r.breakMinutes) : '—'}</td>
              <td className="text-right font-medium tabular">{r.workedMinutes ? fmtMinutes(r.workedMinutes) : '—'}</td>
              <td className="text-right tabular">{r.overtimeMinutes ? <span className="text-violet-700">{fmtMinutes(r.overtimeMinutes)}</span> : '—'}</td>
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
      </table>
    </div>
  );
}

/* --------------------------------- Staff --------------------------------- */
function LiveBoard() {
  const { isAdmin } = useAuth();
  const [department, setDepartment] = useState('');
  const { data: depts } = useDepartments();
  const { data, loading, error, reload } = useApi('/attendance/live', { params: { department: department || undefined }, topics: ['attendance', 'users', 'leaves'] });
  const [filter, setFilter] = useState('all');

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const rows = data.rows;
  const count = (s) => rows.filter((r) => s.includes(r.state)).length;
  const groups = {
    all: rows,
    working: rows.filter((r) => ['working', 'on-break'].includes(r.state)),
    out: rows.filter((r) => r.state === 'checked-out'),
    missing: rows.filter((r) => ['absent', 'not-checked-in'].includes(r.state)),
    off: rows.filter((r) => ['on-leave', 'weekly-off', 'holiday'].includes(r.state)),
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Working now" value={count(['working'])} icon={Zap} tone="green" />
        <StatCard label="On break" value={count(['on-break'])} icon={Clock} tone="amber" />
        <StatCard label="Checked out" value={count(['checked-out'])} icon={UserCheck} tone="slate" />
        <StatCard label="Absent / not in" value={count(['absent', 'not-checked-in'])} icon={UserX} tone="red" />
        <StatCard label="Late today" value={rows.filter((r) => r.record?.status === 'late').length} icon={Timer} tone="orange" />
      </div>
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
          <span className="flex items-center gap-2 text-[13px] font-semibold"><Radio className="size-4 text-emerald-600" /> Live · {fmtDate(data.date, 'EEEE, dd MMM')}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-44" options={[{ value: 'all', label: `Everyone (${rows.length})` }, { value: 'working', label: `Working (${groups.working.length})` }, { value: 'out', label: `Checked out (${groups.out.length})` }, { value: 'missing', label: `Not in (${groups.missing.length})` }, { value: 'off', label: `Off / leave (${groups.off.length})` }]} />
            {isAdmin && <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-44" placeholder="All departments" options={depts.map((d) => ({ value: d._id, label: d.name }))} />}
          </div>
        </div>
        <div className="overflow-x-auto scrollbar-thin">
          <table className="table">
            <thead>
              <tr><th>Employee</th><th>Status</th><th>Expected in</th><th>Actual in</th><th>Expected out</th><th>Actual out</th><th className="text-right">Late</th><th className="text-right">Breaks</th><th className="text-right">Worked</th></tr>
            </thead>
            <tbody>
              {groups[filter].map((r) => (
                <tr key={r.user._id}>
                  <td><UserCell user={r.user} sub={`${r.user.employeeId || ''} · ${r.user.department?.name || ''}`} /></td>
                  <td><StatusBadge status={r.state} /></td>
                  <td className="text-muted tabular">{fmtHHMM(r.schedule?.start)}</td>
                  <td className="whitespace-nowrap tabular">{r.record?.checkIn ? fmtTime(r.record.checkIn) : '—'}</td>
                  <td className="text-muted tabular">{fmtHHMM(r.schedule?.end)}</td>
                  <td className="whitespace-nowrap tabular">{r.record?.checkOut ? fmtTime(r.record.checkOut) : '—'}</td>
                  <td className={cx('text-right tabular', r.record?.status === 'late' && 'font-medium text-amber-700')}>{r.record?.lateMinutes ? `${r.record.lateMinutes}m` : '—'}</td>
                  <td className="text-right text-muted tabular">{r.record?.breaks?.length ? `${r.record.breaks.length}×` : '—'}</td>
                  <td className="text-right font-medium tabular">{r.workedMinutes ? fmtMinutes(r.workedMinutes) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!groups[filter].length && <EmptyState compact title="No one in this group" />}
        </div>
      </Card>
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
          <h4 className="mb-2 text-[12.5px] font-semibold text-gray-700">Audit trail</h4>
          <ul className="space-y-2 text-[12.5px]">
            {record.corrections.map((c) => (
              <li key={c._id} className="rounded-lg bg-gray-50 px-3 py-2">
                <span className="font-medium">{c.by?.name || 'Admin'}</span> · {fmtDateTime(c.at)}
                <div className="text-gray-600">{c.reason}</div>
                <div className="text-[11.5px] text-muted">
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
        <h3 className="font-semibold">{data?.user?.name}</h3>
        <p className="text-[12.5px] text-muted">{data?.user?.designation} · Shift {fmtHHMM(data?.user?.schedule?.start)} – {fmtHHMM(data?.user?.schedule?.end)}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3">
          {[
            ['Attendance', `${s.attendanceRate ?? 0}%`], ['Working days', s.workingDays ?? 0], ['Present', s.present ?? 0], ['Late', s.late ?? 0],
            ['Half days', s.halfDay ?? 0], ['Absent', s.absent ?? 0], ['Leave', s.leave ?? 0], ['Holidays', s.holiday ?? 0],
            ['Hours', fmtMinutes(s.workedMinutes)], ['Overtime', fmtMinutes(s.overtimeMinutes)], ['Late minutes', s.lateMinutes ?? 0], ['Missing check-outs', s.missingCheckout ?? 0],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-gray-50 px-3 py-2">
              <dt className="text-[11.5px] text-muted">{k}</dt>
              <dd className="text-[16px] font-semibold tabular">{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
