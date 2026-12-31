import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, ClipboardList, Columns3, List, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDirectory, useProjectList, userOptions } from '../hooks/useLookups';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageLoader, Table, SearchInput, Segmented, Select, StatusBadge, cx } from '../components/ui';
import { TaskCard, TaskDrawer, TaskFormModal, canApprove } from '../components/TaskViews';
import { EMPLOYEE_TASK_STATUSES, TASK_PRIORITIES, TASK_STATUSES, TASK_TYPES } from '../lib/constants';
import { dueInfo, fmtDate } from '../lib/format';

const COLUMN_ACCENT = { 'Not Started': 'bg-gray-400', Assigned: 'bg-[#6a4ce2]', 'In Progress': 'bg-brand-500', 'Under Review': 'bg-[#ee7fac]', 'On Hold': 'bg-[#f2a600]', Delayed: 'bg-[#ec4647]', Completed: 'bg-[#008a17]' };
const BOARD_ORDER = ['Assigned', 'Not Started', 'In Progress', 'Under Review', 'On Hold', 'Delayed', 'Completed'];

export default function Tasks() {
  const { isStaff, user } = useAuth();
  const team = isStaff || !!user.canAssign; // sees other people's tasks
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState(() => localStorage.getItem('tasks_view') || 'board');
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const { data: users } = useDirectory();
  const { data: projects } = useProjectList();

  const filters = {
    status: params.get('status') || '',
    assignee: params.get('assignee') || '',
    project: params.get('project') || '',
    priority: params.get('priority') || '',
    type: params.get('type') || '',
    overdue: params.get('overdue') || '',
  };
  const setFilter = (k, v) => {
    const next = new URLSearchParams(params);
    v ? next.set(k, v) : next.delete(k);
    setParams(next, { replace: true });
  };
  const openId = params.get('open');
  const setOpen = (id) => setFilter('open', id);

  const apiParams = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const { data, setData, loading, error, reload } = useApi('/tasks', { params: apiParams, topics: ['tasks'] });

  const tasks = useMemo(() => {
    const list = data || [];
    if (!q) return list;
    const s = q.toLowerCase();
    return list.filter((t) => t.title.toLowerCase().includes(s) || t.assignee?.name?.toLowerCase().includes(s) || t.project?.name?.toLowerCase().includes(s));
  }, [data, q]);

  const changeView = (v) => {
    setView(v);
    localStorage.setItem('tasks_view', v);
  };

  const moveTask = async (task, status) => {
    if (task.status === status) return;
    if (!isStaff && !canApprove(user, task) && !EMPLOYEE_TASK_STATUSES.includes(status)) return toast.error('Move it to "Under Review" – your team leader will mark it Completed.');
    const prev = data;
    setData((list) => list.map((t) => (t._id === task._id ? { ...t, status } : t)));
    try {
      await api.put(`/tasks/${task._id}`, { status });
      toast.success(`Moved to ${status}`);
    } catch (e) {
      setData(prev);
      toast.error(errMsg(e));
    }
  };

  const activeFilters = Object.entries(filters).filter(([, v]) => v);
  const nameOf = (k, v) => (k === 'assignee' ? users.find((u) => u._id === v)?.name : k === 'project' ? projects.find((p) => p._id === v)?.name : k === 'overdue' ? 'Overdue' : v);

  return (
    <div>
      <PageHeader
        title={team ? 'Tasks' : 'My tasks'}
        subtitle={team ? 'Assign, track and review work across the team' : 'All your work, in one place'}
        actions={
          <>
            <Segmented value={view} onChange={changeView} options={[{ value: 'board', label: 'Board', icon: Columns3 }, { value: 'list', label: 'List', icon: List }]} />
            <Button icon={Plus} onClick={() => setCreating(true)}>{isStaff ? 'New task' : 'Add task'}</Button>
          </>
        }
      />

      <Card className="mb-5 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={q} onChange={setQ} placeholder="Search tasks…" className="w-full sm:w-64" />
          <Select value={filters.status} onChange={(e) => setFilter('status', e.target.value)} className="w-40 max-sm:w-[calc(50%-4px)]" placeholder="All statuses" options={TASK_STATUSES} />
          {team && <Select value={filters.assignee} onChange={(e) => setFilter('assignee', e.target.value)} className="w-44 max-sm:w-[calc(50%-4px)]" placeholder="All employees" options={userOptions(users, { department: user.role !== 'admin' ? user.department?._id : undefined })} />}
          <Select value={filters.project} onChange={(e) => setFilter('project', e.target.value)} className="w-44 max-sm:w-[calc(50%-4px)]" placeholder="All projects" options={projects.map((p) => ({ value: p._id, label: p.name }))} />
          <Select value={filters.priority} onChange={(e) => setFilter('priority', e.target.value)} className="w-36 max-sm:w-[calc(50%-4px)]" placeholder="Any priority" options={TASK_PRIORITIES} />
          <Select value={filters.type} onChange={(e) => setFilter('type', e.target.value)} className="w-36 max-sm:w-[calc(50%-4px)]" placeholder="Any type" options={TASK_TYPES} />
          <Button variant={filters.overdue ? 'danger' : 'secondary'} size="md" icon={AlertTriangle} onClick={() => setFilter('overdue', filters.overdue ? '' : 'true')}>Overdue</Button>
        </div>
        {activeFilters.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {activeFilters.map(([k, v]) => (
              <button key={k} onClick={() => setFilter(k, '')} className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2.5 py-1.5 text-[12px] font-bold text-white hover:bg-brand-700">
                {nameOf(k, v)} <X className="size-3" />
              </button>
            ))}
            <button onClick={() => setParams({}, { replace: true })} className="text-[12px] text-muted hover:text-ink">Clear all</button>
          </div>
        )}
      </Card>

      {loading && !data ? (
        <PageLoader />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : tasks.length === 0 ? (
        <Card><EmptyState icon={ClipboardList} title="No tasks found" message={isStaff ? 'Try different filters, or assign a new task.' : 'Nothing assigned to you with these filters.'} action={<Button icon={Plus} onClick={() => setCreating(true)}>{isStaff ? 'New task' : 'Add task'}</Button>} /></Card>
      ) : view === 'board' ? (
        <Board tasks={tasks} onOpen={(t) => setOpen(t._id)} onMove={moveTask} statusFilter={filters.status} />
      ) : (
        <TaskTable tasks={tasks} onOpen={(t) => setOpen(t._id)} />
      )}

      <TaskFormModal open={creating} onClose={() => setCreating(false)} defaults={filters.project ? { project: filters.project } : undefined} onSaved={() => reload(true)} />
      <TaskDrawer taskId={openId} onClose={() => setOpen('')} onChanged={() => reload(true)} />
    </div>
  );
}

function Board({ tasks, onOpen, onMove, statusFilter }) {
  const [dragOver, setDragOver] = useState(null);
  const columns = statusFilter ? [statusFilter] : BOARD_ORDER.filter((s) => s !== 'Not Started' || tasks.some((t) => t.status === 'Not Started'));
  return (
    <div className="-mx-4 flex gap-5 overflow-x-auto px-4 pt-3 pb-6 max-sm:snap-x max-sm:snap-mandatory scrollbar-thin">
      {columns.map((status) => {
        const list = tasks.filter((t) => t.status === status);
        return (
          <div
            key={status}
            onDragOver={(e) => { e.preventDefault(); setDragOver(status); }}
            onDragLeave={() => setDragOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(null);
              const t = tasks.find((x) => x._id === e.dataTransfer.getData('text/plain'));
              if (t) onMove(t, status);
            }}
            className={cx('flex w-[300px] shrink-0 max-sm:w-[84vw] max-sm:snap-center flex-col rounded-lg transition-[background-color,box-shadow] duration-200', dragOver === status ? 'nm-inset ring-2 ring-brand-500' : 'nm-inset')}
          >
            <div className="flex items-center gap-2.5 px-4 pt-4 pb-3">
              <span className={cx('diamond size-2.5', COLUMN_ACCENT[status])} />
              <span className="font-display text-[14.5px] font-bold tracking-[-0.02em]">{status}</span>
              <span className="figure ml-auto text-[16px] text-gray-600">{list.length}</span>
            </div>
            <div className="flex max-h-[calc(100vh-320px)] min-h-24 flex-col gap-4 overflow-y-auto px-3.5 pt-2 pb-4 scrollbar-thin">
              {list.map((t) => (
                <div key={t._id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', t._id)}>
                  <TaskCard task={t} onOpen={onOpen} />
                </div>
              ))}
              {!list.length && <p className="rounded-md border-[1.5px] border-dashed border-gray-300 py-7 text-center text-[12.5px] text-muted">Drop tasks here</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TaskTable({ tasks, onOpen }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto scrollbar-thin">
        <Table>
          <thead>
            <tr><th>Task</th><th>Assignee</th><th>Project</th><th>Priority</th><th>Status</th><th>Deadline</th><th className="text-right">Est / Actual</th></tr>
          </thead>
          <tbody>
            {tasks.map((t) => {
              const due = dueInfo(t.deadline, t.status);
              return (
                <tr key={t._id} className="cursor-pointer" onClick={() => onOpen(t)}>
                  <td className="max-w-[340px]">
                    <div className="truncate font-bold">{t.title}</div>
                    <div className="text-[12px] text-muted">{t.type} · assigned {fmtDate(t.assignedDate, 'dd MMM')}</div>
                  </td>
                  <td><span className="flex items-center gap-2 whitespace-nowrap"><Avatar user={t.assignee} size={24} />{t.assignee?.name}</span></td>
                  <td className="max-w-[180px] truncate text-muted">{t.project?.name || '—'}</td>
                  <td><StatusBadge status={t.priority} /></td>
                  <td><StatusBadge status={t.status} /></td>
                  <td className={cx('whitespace-nowrap text-[12.5px]', due.tone === 'danger' ? 'font-bold text-red-600' : due.tone === 'warn' ? 'text-amber-700' : 'text-muted')}>{due.label}</td>
                  <td className="text-right whitespace-nowrap text-muted tabular">{t.estimatedHours || 0}h / <span className={cx(t.actualHours > t.estimatedHours && t.estimatedHours ? 'text-red-600' : 'text-ink')}>{t.actualHours || 0}h</span></td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </div>
      <div className="border-t border-line px-4 py-2.5 text-[12px] text-muted">{tasks.length} task{tasks.length === 1 ? '' : 's'}{tasks.some((t) => t.comments?.length) && <Badge tone="gray" className="ml-2">Click a row for details & comments</Badge>}</div>
    </Card>
  );
}
