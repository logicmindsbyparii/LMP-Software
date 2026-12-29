import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, FileText, Lock, MessageSquareText, Plus, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDirectory, userOptions } from '../hooks/useLookups';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, IconButton, Input, Modal, PageHeader, PageLoader, Select, StatusBadge, Tabs, Textarea, UserCell, cx } from '../components/ui';
import FileUpload, { AttachmentList } from '../components/FileUpload';
import { ago, dateKey, fmtDate, keyToDate } from '../lib/format';

export default function DailyReports() {
  const { isStaff, isAdmin } = useAuth();
  const [tab, setTab] = useState(isStaff ? 'team' : 'mine');
  const tabs = [...(isStaff ? [{ value: 'team', label: 'Team reports' }, { value: 'employee', label: 'Employee activity' }] : []), ...(isAdmin ? [] : [{ value: 'mine', label: 'My reports' }])];
  return (
    <div>
      <PageHeader title="Daily work reports" subtitle={isStaff ? 'See what everyone worked on, what is blocked and what is planned next' : "Tell your team what you did today and what's next"} />
      {tabs.length > 1 && <div className="mb-6"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>}
      {tab === 'mine' && <MyReports />}
      {tab === 'team' && <TeamReports />}
      {tab === 'employee' && <EmployeeActivity />}
    </div>
  );
}

/* ------------------------------- Employee -------------------------------- */
const EMPTY = { completed: '', inProgress: '', pending: '', issues: '', tomorrow: '', timeEntries: [{ task: '', title: '', hours: '' }], attachments: [] };

function MyReports() {
  const { user } = useAuth();
  const { data: today, setData: setToday, loading } = useApi('/daily-reports/today', { topics: ['daily-reports'] });
  const { data: history, reload } = useApi('/daily-reports', { params: { user: user._id }, topics: ['daily-reports'], initial: [] });
  const { data: myTasks } = useApi('/tasks', { params: { assignee: user._id }, initial: [] });
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (today) setForm({ ...EMPTY, ...today, timeEntries: today.timeEntries?.length ? today.timeEntries.map((t) => ({ task: t.task?._id || '', title: t.title, hours: t.hours })) : EMPTY.timeEntries });
  }, [today]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));
  const setEntry = (i, k, v) => setForm((f) => ({ ...f, timeEntries: f.timeEntries.map((t, idx) => (idx === i ? { ...t, [k]: v, ...(k === 'task' && v ? { title: myTasks.find((x) => x._id === v)?.title || t.title } : {}) } : t)) }));
  const total = form.timeEntries.reduce((s, t) => s + (Number(t.hours) || 0), 0);
  const locked = today?.status === 'reviewed';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/daily-reports', { ...form, timeEntries: form.timeEntries.map((t) => ({ ...t, task: t.task || undefined, hours: Number(t.hours) || 0 })) });
      setToday(r.data);
      reload(true);
      toast.success(today ? 'Report updated' : 'Report submitted – thank you!');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader />;
  const openTasks = myTasks.filter((t) => t.status !== 'Completed');

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <Card className="xl:col-span-3">
        <CardHeader
          icon={FileText}
          title={`Report for ${fmtDate(dateKey(), 'EEEE, dd MMM')}`}
          subtitle={`${user.name} · ${user.department?.name || 'No department'}`}
          action={today ? (locked ? <Badge tone="green"><Lock className="size-3" /> Reviewed</Badge> : <Badge tone="blue">Submitted {ago(today.updatedAt)} · editable today</Badge>) : <Badge tone="amber">Not submitted</Badge>}
        />
        <form onSubmit={submit} className="space-y-4 px-5 pb-5">
          {locked && today.reviewComment && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-[13px] text-emerald-900"><b>{today.reviewedBy?.name}:</b> {today.reviewComment}</div>}
          <Field label="Today's completed work" required><Textarea rows={3} value={form.completed} onChange={set('completed')} required disabled={locked} placeholder="What did you finish today?" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Work currently in progress"><Textarea rows={2} value={form.inProgress} onChange={set('inProgress')} disabled={locked} /></Field>
            <Field label="Pending work"><Textarea rows={2} value={form.pending} onChange={set('pending')} disabled={locked} /></Field>
            <Field label="Problems / issues faced"><Textarea rows={2} value={form.issues} onChange={set('issues')} disabled={locked} placeholder="Blockers, bugs, waiting on someone…" /></Field>
            <Field label="Tomorrow's planned work"><Textarea rows={2} value={form.tomorrow} onChange={set('tomorrow')} disabled={locked} /></Field>
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between"><span className="label mb-0">Time spent on each task</span><span className="text-[12px] font-medium text-muted tabular">Total {total.toFixed(1)} h</span></div>
            <div className="space-y-2">
              {form.timeEntries.map((t, i) => (
                <div key={i} className="flex gap-2">
                  <Select value={t.task} onChange={(e) => setEntry(i, 'task', e.target.value)} disabled={locked} className="w-44 shrink-0" placeholder="Other work" options={openTasks.map((x) => ({ value: x._id, label: x.title }))} />
                  <Input value={t.title} onChange={(e) => setEntry(i, 'title', e.target.value)} disabled={locked} placeholder="What you worked on" />
                  <Input type="number" min="0" max="24" step="0.25" value={t.hours} onChange={(e) => setEntry(i, 'hours', e.target.value)} disabled={locked} placeholder="h" className="w-20 shrink-0" />
                  {!locked && <IconButton icon={Trash2} label="Remove row" onClick={() => setForm((f) => ({ ...f, timeEntries: f.timeEntries.filter((_, idx) => idx !== i) }))} />}
                </div>
              ))}
            </div>
            {!locked && <button type="button" onClick={() => setForm((f) => ({ ...f, timeEntries: [...f.timeEntries, { task: '', title: '', hours: '' }] }))} className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-medium text-navy-700 hover:underline"><Plus className="size-3.5" /> Add row</button>}
          </div>
          <Field label="Screenshots / documents">{locked ? <AttachmentList files={form.attachments} /> : <FileUpload value={form.attachments} onChange={set('attachments')} />}</Field>
          {!locked && <div className="flex justify-end"><Button type="submit" icon={Send} loading={busy}>{today ? 'Update report' : 'Submit report'}</Button></div>}
        </form>
      </Card>
      <Card className="xl:col-span-2">
        <CardHeader title="My previous reports" />
        <div className="max-h-[760px] space-y-3 overflow-y-auto px-5 pb-5 scrollbar-thin">
          {history.filter((r) => r.date !== dateKey()).length === 0 && <p className="text-[13px] text-muted">No earlier reports.</p>}
          {history.filter((r) => r.date !== dateKey()).map((r) => <ReportCard key={r._id} report={r} compact />)}
        </div>
      </Card>
    </div>
  );
}

/* --------------------------------- Shared -------------------------------- */
function Section({ label, text, tone }) {
  if (!text) return null;
  return (
    <div>
      <div className={cx('text-[11px] font-semibold tracking-wide uppercase', tone || 'text-muted')}>{label}</div>
      <p className="mt-0.5 text-[13px] whitespace-pre-wrap text-gray-800">{text}</p>
    </div>
  );
}

export function ReportCard({ report: r, compact, onReview }) {
  const total = (r.timeEntries || []).reduce((s, t) => s + t.hours, 0);
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        {compact ? <div className="font-semibold">{fmtDate(r.date, 'EEEE, dd MMM')}</div> : <UserCell user={r.user} sub={`${r.user?.department?.name || ''} · submitted ${ago(r.createdAt)}`} />}
        <div className="flex items-center gap-2">
          <StatusBadge status={r.status} />
          {onReview && r.status !== 'reviewed' && <Button size="sm" variant="secondary" icon={CheckCircle2} onClick={() => onReview(r)}>Review</Button>}
        </div>
      </div>
      <div className="mt-3 space-y-2.5">
        <Section label="Completed" text={r.completed} tone="text-emerald-700" />
        <Section label="In progress" text={r.inProgress} tone="text-blue-700" />
        <Section label="Pending" text={r.pending} tone="text-amber-700" />
        <Section label="Issues" text={r.issues} tone="text-red-700" />
        <Section label="Tomorrow" text={r.tomorrow} tone="text-violet-700" />
      </div>
      {r.timeEntries?.length > 0 && (
        <div className="mt-3 rounded-lg bg-gray-50 p-2.5">
          {r.timeEntries.map((t) => (
            <div key={t._id} className="flex justify-between text-[12.5px]"><span className="truncate text-gray-700">{t.title}</span><span className="font-medium tabular">{t.hours} h</span></div>
          ))}
          <div className="mt-1 flex justify-between border-t border-line pt-1 text-[12.5px] font-semibold"><span>Total</span><span className="tabular">{total} h</span></div>
        </div>
      )}
      {r.attachments?.length > 0 && <div className="mt-3"><AttachmentList files={r.attachments} /></div>}
      {r.status === 'reviewed' && (
        <p className="mt-3 flex items-start gap-1.5 text-[12px] text-emerald-800"><MessageSquareText className="mt-0.5 size-3.5 shrink-0" /> Reviewed by {r.reviewedBy?.name || 'manager'}{r.reviewComment ? `: ${r.reviewComment}` : ''}</p>
      )}
    </div>
  );
}

function ReviewModal({ report, onClose }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setComment(''), [report]);
  const submit = async () => {
    setBusy(true);
    try {
      await api.put(`/daily-reports/${report._id}/review`, { comment });
      toast.success('Report reviewed');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!report} onClose={onClose} title="Review report" subtitle={report && `${report.user?.name} · ${fmtDate(report.date)}`} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={busy}>Mark reviewed</Button></>}>
      <Field label="Feedback (optional)"><Textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Great progress! / Please share the build link tomorrow…" /></Field>
    </Modal>
  );
}

/* --------------------------------- Staff --------------------------------- */
function shiftDay(key, n) {
  const d = keyToDate(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

function TeamReports() {
  const [date, setDate] = useState(dateKey());
  const [reviewing, setReviewing] = useState(null);
  const { data: status } = useApi('/daily-reports/status', { params: { date }, topics: ['daily-reports'] });
  const { data, loading, error, reload } = useApi('/daily-reports', { params: { date }, topics: ['daily-reports'] });
  const submitted = status?.rows.filter((r) => r.report).length || 0;

  return (
    <div className="grid gap-6 xl:grid-cols-4">
      <Card className="xl:col-span-1">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <IconButton icon={ChevronLeft} label="Previous day" onClick={() => setDate(shiftDay(date, -1))} />
          <Input type="date" value={date} max={dateKey()} onChange={(e) => setDate(e.target.value || dateKey())} className="w-auto" />
          <IconButton icon={ChevronRight} label="Next day" onClick={() => date < dateKey() && setDate(shiftDay(date, 1))} />
        </div>
        <div className="px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-[12.5px]"><span className="font-semibold">Submissions</span><span className="text-muted tabular">{submitted}/{status?.rows.length || 0}</span></div>
          <ul className="space-y-1.5">
            {status?.rows.map((r) => (
              <li key={r.user._id} className="flex items-center gap-2 text-[13px]">
                <Avatar user={r.user} size={24} />
                <span className="flex-1 truncate">{r.user.name}</span>
                {r.report ? <CheckCircle2 className="size-4 text-emerald-600" aria-label="Submitted" /> : <CircleDashed className="size-4 text-gray-300" aria-label="Not submitted" />}
              </li>
            ))}
          </ul>
        </div>
      </Card>
      <div className="space-y-4 xl:col-span-3">
        {loading && !data ? <PageLoader /> : error ? <ErrorState message={error} onRetry={reload} /> : data.length === 0 ? (
          <Card><EmptyState icon={FileText} title="No reports for this day yet" message="Reports appear here as soon as employees submit them." /></Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">{data.map((r) => <ReportCard key={r._id} report={r} onReview={setReviewing} />)}</div>
        )}
      </div>
      <ReviewModal report={reviewing} onClose={() => setReviewing(null)} />
    </div>
  );
}

function EmployeeActivity() {
  const { data: users } = useDirectory();
  const options = userOptions(users);
  const [user, setUser] = useState('');
  const [from, setFrom] = useState(shiftDay(dateKey(), -13));
  const [to, setTo] = useState(dateKey());
  const [reviewing, setReviewing] = useState(null);
  const selected = user || options[0]?.value;
  const { data: reports, loading } = useApi(selected ? '/daily-reports' : null, { params: { user: selected, from, to }, topics: ['daily-reports'], initial: [] });
  const { data: tasks } = useApi(selected ? '/tasks' : null, { params: { assignee: selected }, topics: ['tasks'], initial: [] });
  const hours = reports.reduce((s, r) => s + (r.timeEntries || []).reduce((a, t) => a + t.hours, 0), 0);
  const issues = reports.filter((r) => r.issues?.trim()).length;

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <Field label="Employee" className="w-56"><Select value={selected || ''} onChange={(e) => setUser(e.target.value)} options={options} /></Field>
        <Field label="From"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} min={from} max={dateKey()} onChange={(e) => setTo(e.target.value)} /></Field>
        <div className="ml-auto flex gap-2">
          <Badge tone="blue">{reports.length} reports</Badge>
          <Badge tone="violet">{hours.toFixed(1)} h logged</Badge>
          <Badge tone={issues ? 'red' : 'gray'}>{issues} with issues</Badge>
          <Badge tone="green">{tasks.filter((t) => t.status === 'Completed').length} tasks done</Badge>
          <Badge tone="amber">{tasks.filter((t) => t.status !== 'Completed').length} open</Badge>
        </div>
      </Card>
      {loading ? <PageLoader /> : reports.length === 0 ? <Card><EmptyState title="No reports in this period" /></Card> : (
        <ol className="relative space-y-4 border-l-2 border-line pl-6">
          {reports.map((r) => (
            <li key={r._id} className="relative">
              <span className="absolute top-4 -left-[33px] size-3.5 rounded-full border-[3px] border-white bg-navy-600 ring-1 ring-line" />
              <ReportCard report={r} compact onReview={setReviewing} />
            </li>
          ))}
        </ol>
      )}
      <ReviewModal report={reviewing} onClose={() => setReviewing(null)} />
    </div>
  );
}
