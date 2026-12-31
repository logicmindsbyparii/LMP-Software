import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity, AlarmClock, AlertTriangle, ArrowRight, Briefcase, CalendarDays, CheckCircle2, ClipboardList, Clock, FileText, FolderKanban, ListTodo,
  LogIn, LogOut, Megaphone, Pin, Plus, TrendingUp, UserCheck, UserX, Users, Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Avatar, AvatarStack, Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, Table, Progress, StatCard, StatGrid, StatusBadge, UserCell, cx } from '../components/ui';
import { Bars, Donut, Trend } from '../components/charts';
import { Dial } from '../components/Dial';
import CheckInPanel from '../components/CheckInPanel';
import { TaskCard, TaskDrawer, TaskFormModal } from '../components/TaskViews';
import { ago, dueInfo, fmtDate, fmtDateTime, fmtHHMM, fmtMinutes, fmtTime, relDay, fmtLate, readable } from '../lib/format';
import { SERIES } from '../lib/constants';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

const STATUS_COLORS = { 'Not Started': '#9aa1b1', Assigned: SERIES[6], 'In Progress': SERIES[0], 'Under Review': SERIES[4], 'On Hold': SERIES[3], Delayed: SERIES[7], Completed: SERIES[5] };

export default function Dashboard() {
  const { isStaff } = useAuth();
  return isStaff ? <AdminDashboard /> : <EmployeeDashboard />;
}

const mins = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : 0);
const STATE_TEXT = { absent: 'Absent', 'not-checked-in': 'Not in yet', 'not-started': 'Not started yet', 'on-leave': 'On leave', 'weekly-off': 'Weekly off', holiday: 'Holiday' };
const DIAL_TONE = { working: 'brand', 'on-break': 'amber', 'checked-out': 'green' };

/** Greeting plus today's people, team by team. Each ring fills with the hours worked. */
function TodayDeck({ title, subtitle, actions, live, cards: c }) {
  const teams = Object.values(live.reduce((m, r) => {
    const d = r.user.department;
    const key = d?._id || 'none';
    (m[key] ||= { key, name: d?.name || 'No team', rows: [] }).rows.push(r);
    return m;
  }, {})).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <section className="deck flex flex-col gap-6 rounded-xl px-6 py-7 sm:px-8 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="display text-[30px] leading-[1.05] sm:text-[38px]">{title}</h1>
          <p className="mt-2 text-[14.5px] text-brand-50">{subtitle}</p>
          <p className="mt-4 text-[14px] font-bold">{c.currentlyWorking} working now, {c.onBreak} on break, {c.absentToday + (c.notCheckedIn || 0)} not in</p>
        </div>
        <div className="flex flex-wrap gap-3">{actions}</div>
      </section>
      {live.length > 0 && (
        <div className="grid gap-6 xl:grid-cols-2">
          {teams.map((t) => {
            const here = t.rows.filter((r) => ['working', 'on-break'].includes(r.state)).length;
            return (
              <Card key={t.key} className="p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-[18px] font-bold tracking-[-0.03em]">{t.name}</h2>
                  <span className="text-[13px] font-semibold text-muted">{here} of {t.rows.length} in office</span>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-4">
                  {t.rows.map((r) => {
                    const shift = mins(r.schedule?.end) - mins(r.schedule?.start);
                    const on = DIAL_TONE[r.state];
                    const text = on ? (r.state === 'on-break' ? 'On break' : `${fmtMinutes(r.workedMinutes)}${r.state === 'checked-out' ? ', left' : ''}`) : STATE_TEXT[r.state] || 'Not in yet';
                    return (
                      <Link key={r.user._id} to={`/employees/${r.user._id}`} className="group flex min-w-0 flex-col items-center text-center">
                        <Dial value={on && shift > 0 ? (r.workedMinutes / shift) * 100 : 0} tone={on || 'brand'} size={92} className="transition-shadow duration-300 group-hover:shadow-card" label={`${r.user.name}: ${text}`}>
                          <Avatar user={r.user} size={54} />
                        </Dial>
                        <span className="mt-3 max-w-full truncate text-[14px] font-bold group-hover:text-brand-700">{r.user.name}</span>
                        <span className={cx('text-[12.5px] font-semibold', r.state === 'absent' ? 'text-red-600' : r.state === 'on-break' ? 'text-amber-800' : 'text-muted')}>{text}</span>
                      </Link>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ================================ ADMIN ================================= */
function AdminDashboard() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi('/dashboard/overview', { topics: ['attendance', 'tasks', 'projects', 'dashboard', 'activity', 'daily-reports', 'leaves'] });
  const [assignOpen, setAssignOpen] = useState(false);
  const [openTask, setOpenTask] = useState(null);

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  const c = data.cards;

  const cards = [
    { label: 'Total employees', value: c.totalEmployees, icon: Users, tone: 'navy', to: '/employees' },
    { label: 'Present today', value: c.presentToday, icon: UserCheck, tone: 'green', hint: `of ${c.scheduledToday} scheduled`, to: '/attendance' },
    { label: 'Absent today', value: c.absentToday, icon: UserX, tone: 'red', hint: c.notCheckedIn ? `${c.notCheckedIn} yet to arrive` : c.onLeave ? `${c.onLeave} on leave` : undefined, to: '/attendance' },
    { label: 'Working now', value: c.currentlyWorking, icon: Zap, tone: 'blue', hint: c.onBreak ? `${c.onBreak} on break` : undefined, to: '/attendance' },
    { label: 'Active projects', value: c.activeProjects, icon: FolderKanban, tone: 'violet', to: '/projects' },
    { label: 'Active tasks', value: c.activeTasks, icon: Activity, tone: 'blue', hint: 'In progress', to: '/tasks?status=In Progress' },
    { label: 'Completed tasks', value: c.completedTasks, icon: CheckCircle2, tone: 'green', to: '/tasks?status=Completed' },
    { label: 'Pending tasks', value: c.pendingTasks, icon: ListTodo, tone: 'amber', to: '/tasks' },
    { label: 'Overdue tasks', value: c.overdueTasks, icon: AlertTriangle, tone: 'red', to: '/tasks?overdue=true' },
    { label: "Today's check-ins", value: c.checkInsToday, icon: LogIn, tone: 'slate', to: '/attendance' },
    { label: "Today's check-outs", value: c.checkOutsToday, icon: LogOut, tone: 'slate', to: '/attendance' },
    { label: 'Reports submitted', value: c.reportsToday, icon: FileText, tone: 'orange', hint: `of ${c.presentToday} present`, to: '/daily-reports' },
  ];

  const statusData = Object.entries(STATUS_COLORS)
    .filter(([s]) => s !== 'Completed')
    .map(([name, color]) => ({ name, value: data.tasksByStatus[name] || 0, color }));

  return (
    <div className="space-y-6">
      <TodayDeck
        live={data.live}
        cards={c}
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        subtitle={`Here's what's happening across ${user.role === 'manager' ? user.department?.name || 'your team' : 'the company'} today.`}
        actions={
          <>
            {isAdmin && <Button variant="glass" icon={Megaphone} onClick={() => navigate('/announcements')}>Announce</Button>}
            {isAdmin && <Button variant="glass" icon={FolderKanban} onClick={() => navigate('/projects?new=1')}>New project</Button>}
            <Button variant="light" icon={Plus} onClick={() => setAssignOpen(true)}>Assign task</Button>
          </>
        }
      />

      <StatGrid className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {cards.map((k) => (
          <StatCard key={k.label} {...k} onClick={() => navigate(k.to)} />
        ))}
      </StatGrid>

      {c.pendingLeaves > 0 && (
        <Link to="/leaves" className="card group flex items-center gap-3 px-5 py-4 text-[14px] font-bold text-brand-700 transition-shadow hover:shadow-lift">
          <CalendarDays className="size-4" /> {c.pendingLeaves} leave request{c.pendingLeaves > 1 ? 's' : ''} waiting for your approval <ArrowRight className="ml-auto size-[18px] shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
        </Link>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader icon={Clock} title="Live employee attendance" subtitle="Changes as people check in and out" action={<Link to="/attendance" className="link">Open attendance</Link>} />
          <div className="max-h-[420px] overflow-auto scrollbar-thin">
            <Table>
              <thead className="sticky top-0 z-10">
                <tr><th>Employee</th><th>Status</th><th>Shift</th><th>Check in</th><th>Check out</th><th className="text-right">Worked</th></tr>
              </thead>
              <tbody>
                {data.live.map((r) => (
                  <tr key={r.user._id}>
                    <td><UserCell user={r.user} sub={r.user.department?.name} /></td>
                    <td><StatusBadge status={r.state} />{r.record?.status === 'late' && <Badge tone="amber" className="ml-1">Late {fmtLate(r.record.lateMinutes)}</Badge>}</td>
                    <td className="text-muted whitespace-nowrap">{fmtHHMM(r.schedule?.start)} – {fmtHHMM(r.schedule?.end)}</td>
                    <td className="whitespace-nowrap tabular">{r.record?.checkIn ? fmtTime(r.record.checkIn) : '—'}</td>
                    <td className="whitespace-nowrap tabular">{r.record?.checkOut ? fmtTime(r.record.checkOut) : '—'}</td>
                    <td className="text-right font-bold whitespace-nowrap tabular">{r.workedMinutes ? fmtMinutes(r.workedMinutes) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            {!data.live.length && <EmptyState compact title="No employees yet" />}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader icon={TrendingUp} title="Attendance, last 7 days" />
            <div className="px-3 pb-3">
              <Trend data={data.trend.map((t) => ({ ...t, day: relDay(`${t.date}T12:00:00`) === 'Today' ? 'Today' : fmtDate(t.date, 'EEE') }))} x="day" series={[{ key: 'present', label: 'Present' }, { key: 'late', label: 'Late', color: SERIES[1] }]} height={190} />
            </div>
          </Card>
          <Card>
            <CardHeader icon={ListTodo} title="Pending work" subtitle={`${c.pendingTasks} open tasks by status`} />
            <div className="px-5 pb-5">
              <Donut data={statusData} height={150} centerLabel="open" />
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader icon={Users} title="Employee working status" subtitle="Who is working, and how much is on their plate" />
          <div className="max-h-[400px] overflow-auto scrollbar-thin">
            <Table>
              <thead className="sticky top-0 z-10"><tr><th>Employee</th><th>Now</th><th className="text-right">Open</th><th className="text-right">Active</th><th className="text-right">Overdue</th><th className="text-right">Est. hours</th></tr></thead>
              <tbody>
                {data.employeeWorkload.map((r) => (
                  <tr key={r.user._id} className="cursor-pointer" onClick={() => navigate(`/tasks?assignee=${r.user._id}`)}>
                    <td><UserCell user={r.user} /></td>
                    <td><StatusBadge status={r.state} /></td>
                    <td className="text-right font-bold tabular">{r.open}</td>
                    <td className="text-right tabular">{r.active}</td>
                    <td className={cx('text-right tabular', r.overdue && 'font-bold text-red-600')}>{r.overdue}</td>
                    <td className="text-right text-muted tabular">{Math.round(r.hours || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader icon={Briefcase} title="Department-wise workload" subtitle="Open tasks by stage" />
          <div className="px-3 pb-4">
            {data.workload.length ? (
              <Bars
                data={data.workload}
                x="department"
                stacked
                height={240}
                series={[
                  { key: 'waiting', label: 'Not started', color: SERIES[6] },
                  { key: 'inProgress', label: 'In progress', color: SERIES[0] },
                  { key: 'review', label: 'Review', color: SERIES[4] },
                  { key: 'blocked', label: 'Held / delayed', color: SERIES[7] },
                ]}
              />
            ) : (
              <EmptyState compact title="No departments" />
            )}
            <div className="mt-2 grid grid-cols-2 gap-2 px-2">
              {data.workload.map((w) => (
                <div key={w.department} className="well px-3 py-2.5 text-[12.5px]">
                  <div className="font-bold text-ink">{w.department}</div>
                  <div className="text-muted">{w.open} open · {w.employees} people · {Math.round(w.hours)}h est.</div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader icon={FolderKanban} title="Active project progress" action={<Link to="/projects" className="link">All projects</Link>} />
          <div className="divide-y divide-line/70 px-5 pb-2">
            {data.projects.length === 0 && <EmptyState compact title="No active projects" />}
            {data.projects.map((p) => (
              <Link key={p._id} to={`/projects/${p._id}`} className="group flex items-center gap-4 py-3.5">
                <Dial value={p.progress} tone={p.taskStats.overdue ? 'amber' : 'brand'} size={56} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-bold transition-colors group-hover:text-brand-600">{p.name}</span>
                    {p.taskStats.overdue > 0 && <Badge tone="red">{p.taskStats.overdue} overdue</Badge>}
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-muted">{p.client || p.category} · due {fmtDate(p.deadline, 'dd MMM')} · {p.taskStats.completed}/{p.taskStats.total} tasks</div>
                  <Progress value={p.progress} className="mt-2.5" tone={p.taskStats.overdue ? 'amber' : 'navy'} />
                </div>
                <AvatarStack users={p.members} max={3} size={24} />
              </Link>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader icon={AlarmClock} title="Upcoming deadlines" subtitle="Next 14 days" />
          <div className="max-h-[380px] divide-y divide-line/70 overflow-auto px-5 pb-2 scrollbar-thin">
            {data.deadlines.length === 0 && <EmptyState compact title="No deadlines in the next 2 weeks" />}
            {data.deadlines.map((d) => {
              const due = dueInfo(d.date, d.status);
              return (
                <button key={`${d.kind}-${d._id}`} onClick={() => (d.kind === 'task' ? setOpenTask(d._id) : navigate(`/projects/${d._id}`))} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <div className={cx('flex w-12 shrink-0 flex-col items-center rounded-md py-1.5', due.tone === 'warn' ? 'bg-amber-200 text-amber-950' : 'bg-brand-50 text-brand-800')}>
                    <span className="text-[11px] leading-none font-bold">{fmtDate(d.date, 'MMM')}</span>
                    <span className="figure mt-1 text-[19px] leading-none">{fmtDate(d.date, 'dd')}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="truncate font-bold">{d.title}</span>{d.kind === 'project' && <Badge tone="violet">Project</Badge>}</div>
                    <div className="truncate text-[12px] text-muted">{d.who?.name ? `${d.who.name} · ` : ''}{d.project || ''}</div>
                  </div>
                  {d.priority && <StatusBadge status={d.priority} />}
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader icon={ClipboardList} title="Today's task updates" />
          <div className="max-h-[380px] divide-y divide-line/70 overflow-auto px-5 pb-2 scrollbar-thin">
            {data.taskUpdates.length === 0 && <EmptyState compact title="No task updates yet today" />}
            {data.taskUpdates.map((t) => (
              <button key={t._id} onClick={() => setOpenTask(t._id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                <Avatar user={t.assignee} size={28} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold">{t.title}</div>
                  <div className="truncate text-[12px] text-muted">{t.assignee?.name}{t.project ? ` · ${t.project.name}` : ''} · {ago(t.updatedAt)}</div>
                </div>
                <StatusBadge status={t.status} />
              </button>
            ))}
          </div>
        </Card>
        <Card>
          <CardHeader icon={Activity} title="Recent employee activity" action={<Link to="/activity" className="link">Full log</Link>} />
          <div className="max-h-[380px] overflow-auto px-5 pb-3 scrollbar-thin">
            {data.activity.length === 0 && <EmptyState compact title="No activity yet" />}
            <ol className="relative space-y-3 border-l border-line pl-5">
              {data.activity.map((a) => (
                <li key={a._id} className="relative">
                  <span className="diamond absolute top-[5px] -left-[24.5px] size-[7px] bg-brand-500 ring-4 ring-surface" />
                  <p className="text-[13.5px] font-bold text-gray-800">{readable(a.description)}</p>
                  <p className="text-[12px] text-muted">{a.user?.name} · {fmtDateTime(a.createdAt)}</p>
                </li>
              ))}
            </ol>
          </div>
        </Card>
      </div>

      <TaskFormModal open={assignOpen} onClose={() => setAssignOpen(false)} />
      <TaskDrawer taskId={openTask} onClose={() => setOpenTask(null)} />
    </div>
  );
}

/* =============================== EMPLOYEE =============================== */
function EmployeeDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi('/dashboard/me', { topics: ['tasks', 'attendance', 'announcements', 'calendar', 'daily-reports', 'projects'] });
  const [openTask, setOpenTask] = useState(null);
  const [adding, setAdding] = useState(false);

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  const s = data.month?.summary || {};

  return (
    <div className="space-y-6">
      <PageHeader title={`${greeting()}, ${user.name.split(' ')[0]}`} subtitle={`${user.designation || 'Team member'}${user.department ? ` · ${user.department.name}` : ''}`} actions={<><Button variant="secondary" icon={FolderKanban} onClick={() => navigate('/projects?new=1')}>New project</Button><Button icon={Plus} onClick={() => setAdding(true)}>Add task</Button></>} />
      <TaskFormModal open={adding} onClose={() => setAdding(false)} onSaved={() => reload(true)} />

      {!data.reportSubmitted && data.today.record?.checkIn && (
        <Link to="/daily-reports" className="group flex items-center gap-3 rounded-lg bg-amber-200 px-5 py-4 text-[14px] font-bold text-amber-950 transition-colors hover:bg-amber-300">
          <FileText className="size-[18px] shrink-0" /> You haven't submitted today's work report yet. <span className="ml-auto flex shrink-0 items-center gap-1.5">Submit now <ArrowRight className="size-[18px]" /></span>
        </Link>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <CheckInPanel />
        <StatGrid className="grid-cols-2 sm:grid-cols-3 lg:col-span-2">
          <StatCard label="Open tasks" value={data.taskCounts.open} icon={ListTodo} tone="navy" />
          <StatCard label="In progress" value={data.taskCounts.inProgress} icon={Activity} tone="blue" />
          <StatCard label="Overdue" value={data.taskCounts.overdue} icon={AlertTriangle} tone="red" />
          <StatCard label="Completed this month" value={data.taskCounts.completedThisMonth} icon={CheckCircle2} tone="green" />
          <StatCard label="Days present (month)" value={s.present ?? 0} icon={UserCheck} tone="green" hint={`${s.late || 0} late · ${s.absent || 0} absent`} />
          <StatCard label="Hours this month" value={fmtMinutes(s.workedMinutes)} icon={Clock} tone="violet" hint={s.overtimeMinutes ? `${fmtMinutes(s.overtimeMinutes)} overtime` : undefined} />
        </StatGrid>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader icon={ClipboardList} title="My tasks" subtitle="Sorted by deadline" action={<Link to="/tasks" className="link">View all</Link>} />
          <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
            {data.tasks.length === 0 && <div className="sm:col-span-2"><EmptyState compact icon={CheckCircle2} title="No open tasks" message="Nice work! New assignments will show up here." /></div>}
            {data.tasks.slice(0, 8).map((t) => (
              <TaskCard key={t._id} task={t} onOpen={() => setOpenTask(t._id)} showAssignee={false} status from={t.assignedBy?._id !== user._id ? t.assignedBy?.name : undefined} />
            ))}
          </div>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader icon={Megaphone} title="Announcements" />
            <div className="space-y-3 px-5 pb-5">
              {data.announcements.length === 0 && <p className="text-[13px] text-muted">No announcements.</p>}
              {data.announcements.map((a) => (
                <div key={a._id} className="border-b border-line pb-4 last:border-0 last:pb-0">
                  <div className="flex items-center gap-1.5 font-display text-[14.5px] font-bold tracking-[-0.02em]">{a.pinned && <Pin className="size-3.5 text-brand-600" />}{a.title}</div>
                  {a.body && <p className="mt-1 line-clamp-3 text-[13px] text-gray-700">{a.body}</p>}
                  <p className="mt-2 text-[12px] text-muted">{a.createdBy?.name} · {ago(a.createdAt)}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader icon={CalendarDays} title="Coming up" action={<Link to="/calendar" className="link">Calendar</Link>} />
            <div className="space-y-2 px-5 pb-5">
              {data.events.length === 0 && <p className="text-[13px] text-muted">Nothing scheduled in the next 2 weeks.</p>}
              {data.events.map((e) => (
                <div key={e._id} className="flex items-center gap-3">
                  <div className="flex w-12 shrink-0 flex-col items-center rounded-md bg-brand-50 py-1.5 text-brand-800">
                    <span className="text-[11px] leading-none font-bold">{fmtDate(e.start, 'MMM')}</span>
                    <span className="figure mt-1 text-[18px] leading-none">{fmtDate(e.start, 'dd')}</span>
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-bold">{e.title}</div>
                    <div className="text-[12.5px] text-muted first-letter:uppercase">{e.type.replace('-', ' ')}{!e.allDay && ` · ${fmtTime(e.start)}`}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {data.projects.length > 0 && (
        <Card>
          <CardHeader icon={FolderKanban} title="My projects" />
          <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.projects.map((p) => (
              <Link key={p._id} to={`/projects/${p._id}`} className="well p-4 transition-colors hover:text-brand-700">
                <div className="flex items-center justify-between gap-2"><span className="truncate font-bold">{p.name}</span><StatusBadge status={p.status} /></div>
                <p className="mt-0.5 text-[12px] text-muted">{p.client || p.category}{p.deadline ? ` · due ${fmtDate(p.deadline, 'dd MMM')}` : ''}</p>
                <Progress value={p.progress} showLabel className="mt-3" />
              </Link>
            ))}
          </div>
        </Card>
      )}

      <TaskDrawer taskId={openTask} onClose={() => setOpenTask(null)} />
    </div>
  );
}
