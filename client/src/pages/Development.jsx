import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Blocks, Bug, CheckCircle2, Code2, FolderKanban, Plus, Users, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Avatar, AvatarStack, Badge, Button, Card, CardHeader, EmptyState, ErrorState, PageHeader, PageLoader, Progress, StatCard, StatGrid, StatusBadge, Tabs, cx } from '../components/ui';
import { Dial } from '../components/Dial';
import TeamNow from '../components/TeamNow';
import { Bars } from '../components/charts';
import { TaskDrawer, TaskFormModal } from '../components/TaskViews';
import { ago, dueInfo } from '../lib/format';
import { SERIES } from '../lib/constants';

export default function Development() {
  const { isStaff, user } = useAuth();
  const { data, loading, error, reload } = useApi('/dashboard/development', { topics: ['tasks', 'projects', 'attendance', 'daily-reports'] });
  const [openTask, setOpenTask] = useState(null);
  const [adding, setAdding] = useState(null);
  const [list, setList] = useState('modules');

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data.department) return <EmptyState icon={Code2} title="No development department" message='Create a department with code "DEV" to use this dashboard.' />;
  const s = data.summary;

  return (
    <div className="space-y-6">
      <PageHeader title="Development team" subtitle="Who is building what, module progress, bugs and deadlines" actions={<Button icon={Plus} onClick={() => setAdding({ type: 'Feature' })}>{isStaff ? 'Assign dev task' : 'Add task'}</Button>} />

      <StatGrid className="grid-cols-2 md:grid-cols-4 2xl:grid-cols-8">
        <StatCard label="Developers" value={s.developers} icon={Users} tone="navy" />
        <StatCard label="Working now" value={s.working} icon={Zap} tone="green" />
        <StatCard label="Active tasks" value={s.activeTasks} icon={Code2} tone="blue" />
        <StatCard label="Active projects" value={s.activeProjects} icon={FolderKanban} tone="violet" />
        <StatCard label="Modules done" value={s.modulesDone} icon={CheckCircle2} tone="green" hint={`${s.modulesPending} pending`} />
        <StatCard label="Open bugs" value={s.openBugs} icon={Bug} tone="red" />
        <StatCard label="Bugs fixed" value={s.fixedBugs} icon={CheckCircle2} tone="slate" />
        <StatCard label="Overdue" value={s.overdue} icon={AlertTriangle} tone="orange" />
      </StatGrid>

      <Card>
        <CardHeader icon={Users} title="Developers right now" subtitle="Current work, load and today's report" />
        <TeamNow members={data.developers} onTask={setOpenTask} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-3">
          <CardHeader icon={FolderKanban} title="Project-wise progress" subtitle="Website & application projects" />
          <div className="divide-y divide-line/70 px-5 pb-3">
            {data.projects.length === 0 && <EmptyState compact title="No active development projects" />}
            {data.projects.map((p) => (
              <div key={p._id} className="py-3.5">
                <div className="flex items-center gap-4">
                  <Dial value={p.progress} size={54} />
                  <Link to={`/projects/${p._id}`} className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="truncate font-bold hover:text-brand-700">{p.name}</span><StatusBadge status={p.status} /></div>
                    <div className="truncate text-[12px] text-muted">{p.category} · {p.client || 'Internal'}</div>
                  </Link>
                  <AvatarStack users={p.members} max={3} size={24} />
                </div>
                <Progress value={p.progress} className="mt-3" />
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px]">
                  <Badge tone="slate"><Blocks className="size-3" />Modules {p.modules.done}/{p.modules.total}</Badge>
                  <Badge tone={p.bugs ? 'red' : 'gray'}><Bug className="size-3" />{p.bugs} open bugs</Badge>
                  <Badge tone="gray">{p.taskStats.completed}/{p.taskStats.total} tasks</Badge>
                  {p.deadline && <Badge tone={dueInfo(p.deadline).tone === 'danger' ? 'red' : 'gray'}>{dueInfo(p.deadline).label}</Badge>}
                  {(isStaff || p.members?.some((m) => m._id === user._id)) && <button onClick={() => setAdding({ project: p._id, type: 'Module' })} className="ml-auto font-bold text-brand-700 hover:underline">+ Module</button>}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Workload by developer" subtitle="Open tasks" />
          <div className="px-3 pb-4">
            <Bars data={data.developers.map((d) => ({ name: d.user.name, open: d.openTasks - d.overdue, overdue: d.overdue }))} x="name" stacked horizontal height={Math.max(200, data.developers.length * 38)} series={[{ key: 'open', label: 'On track', color: SERIES[0] }, { key: 'overdue', label: 'Overdue', color: SERIES[7] }]} />
          </div>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-3 px-5 pt-4">
            <Tabs value={list} onChange={setList} tabs={[{ value: 'modules', label: 'Modules', count: data.modules.length }, { value: 'bugs', label: 'Bug fixing', count: data.bugs.filter((b) => b.status !== 'Completed').length }, { value: 'deadlines', label: 'Deadlines' }]} />
            {list === 'bugs' && <Button size="sm" variant="secondary" icon={Bug} onClick={() => setAdding({ type: 'Bug', priority: 'High' })}>Log bug</Button>}
          </div>
          <div className="max-h-[420px] divide-y divide-line/70 overflow-y-auto px-5 py-2 scrollbar-thin">
            {(list === 'modules' ? data.modules : list === 'bugs' ? data.bugs : data.deadlines).map((t) => {
              const due = dueInfo(t.deadline, t.status);
              return (
                <button key={t._id} onClick={() => setOpenTask(t._id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <Avatar user={t.assignee} size={26} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{t.title}</div>
                    <div className="truncate text-[12px] text-muted">{t.project?.name || 'No project'} · <span className={cx(due.tone === 'danger' && 'text-red-600')}>{due.label}</span></div>
                  </div>
                  <StatusBadge status={t.status} />
                </button>
              );
            })}
            {(list === 'modules' ? data.modules : list === 'bugs' ? data.bugs : data.deadlines).length === 0 && <EmptyState compact title="Nothing here" />}
          </div>
        </Card>
        <Card>
          <CardHeader icon={Zap} title="Today's developer activity" />
          <div className="max-h-[440px] overflow-y-auto px-5 pb-4 scrollbar-thin">
            {data.activity.length === 0 && data.reports.length === 0 && <EmptyState compact title="No activity yet today" />}
            <ul className="space-y-2.5">
              {data.reports.map((r) => (
                <li key={r._id} className="flex gap-2.5 text-[13px]">
                  <Avatar user={r.user} size={26} />
                  <div className="min-w-0"><span className="font-bold">{r.user?.name}</span> submitted a daily report <span className="text-muted">· {ago(r.createdAt)}</span><p className="line-clamp-2 text-[12.5px] text-gray-600">{r.completed}</p></div>
                </li>
              ))}
              {data.activity.map((t) => (
                <li key={t._id} className="flex gap-2.5 text-[13px]">
                  <Avatar user={t.assignee} size={26} />
                  <button onClick={() => setOpenTask(t._id)} className="min-w-0 text-left"><span className="font-bold">{t.assignee?.name}</span> · {t.title} <StatusBadge status={t.status} className="ml-1" /> <span className="text-[12px] text-muted">{ago(t.updatedAt)}</span></button>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <TaskDrawer taskId={openTask} onClose={() => setOpenTask(null)} onChanged={() => reload(true)} />
      <TaskFormModal development open={!!adding} onClose={() => setAdding(null)} defaults={adding || undefined} onSaved={() => reload(true)} />
    </div>
  );
}
