import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ClipboardList, FileText, Pencil, Plus, Trash2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorState, KeyValue, PageLoader, Table, StatusBadge, UserCell, cx, useConfirm } from '../components/ui';
import { Dial } from '../components/Dial';
import { AttachmentList } from '../components/FileUpload';
import { Donut } from '../components/charts';
import { TaskDrawer, TaskFormModal } from '../components/TaskViews';
import { ProjectFormModal } from './Projects';
import { dueInfo, fmtDate } from '../lib/format';
import { SERIES } from '../lib/constants';

export default function ProjectDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin, isStaff, user } = useAuth();
  const confirm = useConfirm();
  const { data: p, loading, error, reload } = useApi(`/projects/${id}`, { topics: ['projects', 'tasks'] });
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [openTask, setOpenTask] = useState(null);

  if (loading && !p) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const remove = async () => {
    if (!(await confirm({ title: 'Delete project?', message: `"${p.name}" will be deleted. Its tasks are kept but unlinked from the project.`, confirmText: 'Delete project' }))) return;
    try {
      await api.delete(`/projects/${p._id}`);
      toast.success('Project deleted');
      navigate('/projects');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const counts = p.tasks.reduce((m, t) => ({ ...m, [t.status]: (m[t.status] || 0) + 1 }), {});
  const donut = [
    { name: 'Completed', value: counts.Completed || 0, color: SERIES[5] },
    { name: 'In progress', value: counts['In Progress'] || 0, color: SERIES[0] },
    { name: 'Under review', value: counts['Under Review'] || 0, color: SERIES[4] },
    { name: 'Not started', value: (counts.Assigned || 0) + (counts['Not Started'] || 0), color: SERIES[6] },
    { name: 'On hold / delayed', value: (counts['On Hold'] || 0) + (counts.Delayed || 0), color: SERIES[7] },
  ];
  const memberLoad = p.members.map((m) => ({ ...m, open: p.tasks.filter((t) => t.assignee?._id === m._id && t.status !== 'Completed').length, done: p.tasks.filter((t) => t.assignee?._id === m._id && t.status === 'Completed').length }));

  return (
    <div className="space-y-6">
      <div>
        <Link to="/projects" className="mb-3 inline-flex items-center gap-1 text-[12.5px] font-bold text-muted hover:text-ink"><ArrowLeft className="size-3.5" /> Projects</Link>
        <section className="deck overflow-hidden rounded-xl">
          <div className="flex flex-col-reverse gap-6 px-6 pt-7 pb-7 sm:flex-row sm:px-8">
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={p.status} />{p.taskStats.overdue > 0 && <Badge tone="red">{p.taskStats.overdue} overdue</Badge>}</div>
              <h1 className="display mt-3 text-[32px] leading-[1.05] text-balance sm:text-[44px]">{p.name}</h1>
              <p className="mt-2 text-[15px] text-brand-50">{p.client || 'Internal'}, {p.category}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-8">
                <Button variant="light" icon={Plus} onClick={() => setAdding(true)}>{isStaff ? 'Add task' : 'Add my task'}</Button>
                {(isStaff || p.createdBy === user._id) && <Button variant="glass" icon={Pencil} onClick={() => setEditing(p)}>Edit</Button>}
                {isAdmin && <Button variant="glass" icon={Trash2} onClick={remove}>Delete</Button>}
              </div>
            </div>
            <div className="flex items-center gap-5 sm:flex-col sm:justify-center">
              <Dial onDark tone={p.taskStats.overdue ? 'sun' : 'light'} value={p.progress} size={148} label={`${p.progress}% complete`} />
              <p className="max-w-[22ch] text-[13.5px] font-semibold text-brand-50 sm:text-center">{p.autoProgress ? `${p.taskStats.completed} of ${p.taskStats.total} tasks completed` : 'Progress set manually'}</p>
            </div>
          </div>
        </section>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card className="p-6 lg:col-span-2">
          {p.description && <p className="mb-6 max-w-[70ch] text-[15px] leading-relaxed whitespace-pre-wrap text-gray-700">{p.description}</p>}
          <dl className={cx('grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4', p.description && 'border-t border-line pt-6')}>
            <KeyValue label="Start date">{p.startDate && fmtDate(p.startDate)}</KeyValue>
            <KeyValue label="Deadline">{p.deadline && <span className={cx(dueInfo(p.deadline, p.status === 'Completed' ? 'Completed' : '').tone === 'danger' && 'text-red-600')}>{fmtDate(p.deadline)} {p.status !== 'Completed' && ['danger', 'warn'].includes(dueInfo(p.deadline).tone) && ` (${dueInfo(p.deadline).label.toLowerCase()})`}</span>}</KeyValue>
            <KeyValue label="Lead">{p.lead && <span className="flex items-center gap-1.5"><Avatar user={p.lead} size={20} />{p.lead.name}</span>}</KeyValue>
            <KeyValue label="Budget">{p.budget ? `₹${Number(p.budget).toLocaleString('en-IN')}` : null}</KeyValue>
            <KeyValue label="Departments">{p.departments?.length ? p.departments.map((d) => d.name).join(', ') : null}</KeyValue>
            <KeyValue label="Estimated hours">{Math.round(p.taskStats.estimated)}</KeyValue>
            <KeyValue label="Actual hours">{Math.round(p.taskStats.actual)}</KeyValue>
            <KeyValue label="Overdue tasks"><span className={cx(p.taskStats.overdue && 'font-bold text-red-600')}>{p.taskStats.overdue}</span></KeyValue>
          </dl>
        </Card>
        <Card>
          <CardHeader title="Task breakdown" />
          <div className="px-5 pb-5"><Donut data={donut} height={140} centerLabel="tasks" /></div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader icon={ClipboardList} title={`Tasks (${p.tasks.length})`} />
          {p.tasks.length === 0 ? (
            <EmptyState compact title="No tasks yet" action={<Button size="sm" icon={Plus} onClick={() => setAdding(true)}>{isStaff ? 'Add task' : 'Add my task'}</Button>} />
          ) : (
            <div className="overflow-x-auto scrollbar-thin">
              <Table>
                <thead><tr><th>Task</th><th>Assignee</th><th>Status</th><th>Deadline</th><th className="text-right">Hours</th></tr></thead>
                <tbody>
                  {p.tasks.map((t) => {
                    const due = dueInfo(t.deadline, t.status);
                    return (
                      <tr key={t._id} className="cursor-pointer" onClick={() => setOpenTask(t._id)}>
                        <td><div className="font-bold">{t.title}</div><div className="text-[12px] text-muted">{t.type} · {t.priority}</div></td>
                        <td><span className="flex items-center gap-2 whitespace-nowrap"><Avatar user={t.assignee} size={22} />{t.assignee?.name}</span></td>
                        <td><StatusBadge status={t.status} /></td>
                        <td className={cx('text-[12.5px] whitespace-nowrap', due.tone === 'danger' ? 'text-red-600' : 'text-muted')}>{due.label}</td>
                        <td className="text-right text-muted tabular">{t.actualHours || 0}/{t.estimatedHours || 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>
          )}
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader icon={Users} title={`Team (${p.members.length})`} />
            <div className="space-y-3 px-5 pb-5">
              {memberLoad.length === 0 && <p className="text-[13px] text-muted">No employees assigned.</p>}
              {memberLoad.map((m) => (
                <div key={m._id} className="flex items-center justify-between gap-2">
                  <UserCell user={m} />
                  <div className="flex gap-1"><Badge tone="blue">{m.open} open</Badge><Badge tone="green">{m.done} done</Badge></div>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <CardHeader icon={FileText} title="Documents" />
            <div className="px-5 pb-5">{p.documents?.length ? <AttachmentList files={p.documents} /> : <p className="text-[13px] text-muted">No documents uploaded.</p>}</div>
          </Card>
        </div>
      </div>

      <ProjectFormModal project={editing} onClose={() => setEditing(null)} onSaved={() => reload(true)} />
      <TaskFormModal open={adding} onClose={() => setAdding(false)} defaults={{ project: p._id }} onSaved={() => reload(true)} />
      <TaskDrawer taskId={openTask} onClose={() => setOpenTask(null)} onChanged={() => reload(true)} />
    </div>
  );
}
