import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, CalendarDays, Clock, FileText, Mail, Pencil, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, KeyValue, PageLoader, StatusBadge, Tabs } from '../components/ui';
import AttendanceCalendar from '../components/AttendanceCalendar';
import { TaskCard, TaskDrawer } from '../components/TaskViews';
import { ReportCard } from './DailyReports';
import { EmployeeFormModal } from './Employees';
import { DAYS, fmtDate, fmtHHMM, fmtMinutes, monthKey } from '../lib/format';

export default function EmployeeProfile() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState('overview');
  const [month, setMonth] = useState(monthKey());
  const [editing, setEditing] = useState(null);
  const [openTask, setOpenTask] = useState(null);
  const { data: u, loading, error, reload } = useApi(`/users/${id}`, { topics: ['users'] });
  const { data: att } = useApi('/attendance/calendar', { params: { user: id, month }, topics: ['attendance'] });
  const { data: tasks } = useApi('/tasks', { params: { assignee: id }, topics: ['tasks'], initial: [] });
  const { data: reports } = useApi('/daily-reports', { params: { user: id }, topics: ['daily-reports'], initial: [] });

  if (loading && !u) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const s = att?.summary || {};
  const open = tasks.filter((t) => t.status !== 'Completed');

  return (
    <div className="space-y-6">
      <Link to="/employees" className="inline-flex items-center gap-1 text-[12.5px] font-medium text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Employees</Link>
      <Card className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
        <Avatar user={u} size={72} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-[21px] font-semibold">{u.name}</h1><Badge tone={u.status === 'active' ? 'green' : 'gray'} dot>{u.status}</Badge>{u.role !== 'employee' && <Badge tone="violet">{u.role === 'admin' ? 'Super Admin' : 'Team Leader'}</Badge>}</div>
          <p className="text-[13.5px] text-muted">{u.designation || 'Employee'} · {u.department?.name || 'No department'} · {u.employeeId}</p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-gray-600">
            <span className="flex items-center gap-1.5"><Mail className="size-3.5" />{u.email}</span>
            {u.phone && <span className="flex items-center gap-1.5"><Phone className="size-3.5" />{u.phone}</span>}
            <span className="flex items-center gap-1.5"><Clock className="size-3.5" />{fmtHHMM(u.schedule?.start)} – {fmtHHMM(u.schedule?.end)}</span>
            <span className="flex items-center gap-1.5"><CalendarDays className="size-3.5" />Off: {(u.weeklyOff || []).map((d) => DAYS[d]).join(', ') || 'None'}</span>
          </div>
        </div>
        {isAdmin && <Button variant="secondary" icon={Pencil} onClick={() => setEditing(u)}>Edit profile</Button>}
      </Card>

      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'overview', label: 'Overview' }, { value: 'tasks', label: 'Tasks', count: open.length }, { value: 'reports', label: 'Daily reports', count: reports.length }]} />

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">{att ? <AttendanceCalendar month={month} onMonth={setMonth} days={att.days} /> : <PageLoader />}</Card>
          <Card>
            <CardHeader icon={Briefcase} title="This month" />
            <dl className="grid grid-cols-2 gap-4 px-5 pb-5">
              <KeyValue label="Attendance">{`${s.attendanceRate ?? 0}%`}</KeyValue>
              <KeyValue label="Present">{s.present ?? 0}</KeyValue>
              <KeyValue label="Late">{s.late ?? 0}</KeyValue>
              <KeyValue label="Absent">{s.absent ?? 0}</KeyValue>
              <KeyValue label="Leave">{s.leave ?? 0}</KeyValue>
              <KeyValue label="Half days">{s.halfDay ?? 0}</KeyValue>
              <KeyValue label="Hours worked">{fmtMinutes(s.workedMinutes)}</KeyValue>
              <KeyValue label="Overtime">{fmtMinutes(s.overtimeMinutes)}</KeyValue>
              <KeyValue label="Open tasks">{open.length}</KeyValue>
              <KeyValue label="Completed tasks">{tasks.length - open.length}</KeyValue>
              <KeyValue label="Joined">{fmtDate(u.joiningDate)}</KeyValue>
              <KeyValue label="Last login">{u.lastLogin ? fmtDate(u.lastLogin, 'dd MMM, HH:mm') : 'Never'}</KeyValue>
            </dl>
          </Card>
        </div>
      )}
      {tab === 'tasks' && (
        tasks.length === 0 ? <Card><EmptyState title="No tasks assigned" /></Card> : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {tasks.map((t) => <div key={t._id} className="relative"><TaskCard task={t} onOpen={() => setOpenTask(t._id)} showAssignee={false} /><StatusBadge status={t.status} className="absolute top-3 right-3" /></div>)}
          </div>
        )
      )}
      {tab === 'reports' && (reports.length === 0 ? <Card><EmptyState icon={FileText} title="No reports yet" /></Card> : <div className="grid gap-4 lg:grid-cols-2">{reports.map((r) => <ReportCard key={r._id} report={r} compact />)}</div>)}

      <EmployeeFormModal user={editing} onClose={() => setEditing(null)} onSaved={() => reload(true)} />
      <TaskDrawer taskId={openTask} onClose={() => setOpenTask(null)} />
    </div>
  );
}
