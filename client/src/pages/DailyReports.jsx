import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, FileText, Lock, MessageSquareText, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDirectory, userOptions } from '../hooks/useLookups';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, Field, IconButton, Input, Modal, PageHeader, PageLoader, Select, StatusBadge, Tabs, Textarea, UserCell, cx } from '../components/ui';
import { Dial } from '../components/Dial';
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
// The four questions, in the order people answer them.
const QUESTIONS = [
  { key: 'completed', label: "Today's completed work", required: true, placeholder: 'What did you finish today?', tone: 'text-emerald-800' },
  { key: 'pending', label: 'Pending work', placeholder: 'What is still left?', tone: 'text-amber-800' },
  { key: 'tomorrow', label: "Tomorrow's planned work", placeholder: 'What will you do tomorrow?', tone: 'text-brand-700' },
  { key: 'issues', label: 'Problems / issues faced', placeholder: 'Anything blocking you?', tone: 'text-red-700' },
];
const EMPTY = { completed: '', pending: '', tomorrow: '', issues: '' };

function MyReports() {
  const { user } = useAuth();
  const { data: today, setData: setToday, loading } = useApi('/daily-reports/today', { topics: ['daily-reports'] });
  const { data: history, reload } = useApi('/daily-reports', { params: { user: user._id }, topics: ['daily-reports'], initial: [] });
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (today) setForm(Object.fromEntries(QUESTIONS.map(({ key }) => [key, today[key] || ''])));
    // Ignore live refreshes that bring back the same report, so unsaved edits stay.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today?._id, today?.updatedAt, today?.status]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));
  const locked = today?.status === 'reviewed';

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.post('/daily-reports', form);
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

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <Card className="xl:col-span-3">
        <CardHeader
          icon={FileText}
          title={`Report for ${fmtDate(dateKey(), 'EEEE, dd MMM')}`}
          subtitle={`${user.name}, ${user.department?.name || 'no department'}`}
          action={today ? (locked ? <Badge tone="green"><Lock className="size-3" /> Reviewed</Badge> : <Badge tone="blue">Submitted {ago(today.updatedAt)}, editable today</Badge>) : <Badge tone="amber">Not submitted</Badge>}
        />
        <form onSubmit={submit} className="space-y-4 px-5 pb-5">
          {locked && today.reviewComment && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-[13px] text-emerald-900"><b>{today.reviewedBy?.name}:</b> {today.reviewComment}</div>}
          {QUESTIONS.map(({ key, label, required, placeholder }) => (
            <Field key={key} label={label} required={required}><Textarea rows={3} value={form[key]} onChange={set(key)} required={required} disabled={locked} placeholder={placeholder} /></Field>
          ))}
          {!locked && <div className="flex justify-end"><Button type="submit" size="lg" icon={Send} loading={busy} className="max-sm:w-full">{today ? 'Update report' : 'Submit report'}</Button></div>}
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
      <div className={cx('text-[12.5px] font-bold', tone || 'text-muted')}>{label}</div>
      <p className="mt-0.5 text-[13.5px] leading-relaxed whitespace-pre-wrap text-gray-800">{text}</p>
    </div>
  );
}

export function ReportCard({ report: r, compact, onReview }) {
  return (
    <div className="rounded-lg bg-surface p-5 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {compact ? <div className="font-display text-[16px] font-bold tracking-[-0.025em]">{fmtDate(r.date, 'EEEE, dd MMM')}</div> : <UserCell user={r.user} sub={`Submitted ${ago(r.createdAt)}`} />}
        <div className="flex items-center gap-2">
          <StatusBadge status={r.status} />
          {onReview && r.status !== 'reviewed' && <Button size="sm" variant="secondary" icon={CheckCircle2} onClick={() => onReview(r)}>Review</Button>}
        </div>
      </div>
      <div className="mt-3 space-y-2.5">
        {QUESTIONS.map(({ key, label, tone }) => <Section key={key} label={label} text={r[key]} tone={tone} />)}
      </div>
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
      <Card className="h-fit xl:col-span-1">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <IconButton icon={ChevronLeft} label="Previous day" onClick={() => setDate(shiftDay(date, -1))} />
          <Input type="date" value={date} max={dateKey()} onChange={(e) => setDate(e.target.value || dateKey())} className="w-auto" />
          <IconButton icon={ChevronRight} label="Next day" onClick={() => date < dateKey() && setDate(shiftDay(date, 1))} />
        </div>
        <div className="px-5 py-5">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div><p className="figure text-[38px] leading-none">{submitted}<span className="text-[20px] text-muted">/{status?.rows.length || 0}</span></p><p className="mt-1.5 text-[13px] font-semibold text-muted">reports submitted</p></div>
            <Dial value={status?.rows.length ? (submitted / status.rows.length) * 100 : 0} size={84} />
          </div>
          <ul className="space-y-2.5">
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
  const issues = reports.filter((r) => r.issues?.trim()).length;

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <Field label="Employee" className="w-56"><Select value={selected || ''} onChange={(e) => setUser(e.target.value)} options={options} /></Field>
        <Field label="From"><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} min={from} max={dateKey()} onChange={(e) => setTo(e.target.value)} /></Field>
        <div className="flex flex-wrap gap-2 pb-2 lg:ml-auto">
          <Badge tone="blue">{reports.length} reports</Badge>
          <Badge tone={issues ? 'red' : 'gray'}>{issues} with issues</Badge>
          <Badge tone="green">{tasks.filter((t) => t.status === 'Completed').length} tasks done</Badge>
          <Badge tone="amber">{tasks.filter((t) => t.status !== 'Completed').length} open</Badge>
        </div>
      </Card>
      {loading ? <PageLoader /> : reports.length === 0 ? <Card><EmptyState title="No reports in this period" /></Card> : (
        <ol className="relative space-y-4 border-l-2 border-line pl-6">
          {reports.map((r) => (
            <li key={r._id} className="relative">
              <span className="diamond absolute top-6 -left-[30px] size-[10px] bg-brand-500 ring-4 ring-canvas" />
              <ReportCard report={r} compact onReview={setReviewing} />
            </li>
          ))}
        </ol>
      )}
      <ReviewModal report={reviewing} onClose={() => setReviewing(null)} />
    </div>
  );
}
