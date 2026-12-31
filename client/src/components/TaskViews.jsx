import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, FolderKanban, MessageSquare, Pencil, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDirectory, useProjectList, userOptions } from '../hooks/useLookups';
import { EMPLOYEE_TASK_STATUSES, TASK_PRIORITIES, TASK_STATUSES, TASK_TYPES } from '../lib/constants';
import { ago, dueInfo, fmtDate, fmtDateTime, toInputDate } from '../lib/format';
import FileUpload, { AttachmentList } from './FileUpload';
import { Avatar, Badge, Button, Drawer, Field, Input, KeyValue, Modal, Select, Spinner, StatusBadge, Textarea, cx, useConfirm } from './ui';

const EMPTY = { title: '', description: '', assignees: [], project: '', type: 'Feature', priority: 'Medium', status: 'Assigned', startDate: '', deadline: '', estimatedHours: '', attachments: [] };

/** Create / edit task. Admins and team leaders assign to others; employees add tasks for themselves, and for their team when `canAssign` is on. Marketing tasks use a short form and only list the marketing team; development tasks only list developers. */
export function TaskFormModal({ open, onClose, task, defaults, onSaved, marketing, development }) {
  const { isManager, isStaff, deptCode, user } = useAuth();
  const self = !isStaff;
  const pick = isStaff || !!user.canAssign; // may choose who does the task
  const given = self && !!task && (task.assignee?._id || task.assignee) !== user._id; // a teammate's task: only they change its status
  const short = marketing || (task ? task.department?.code === 'MKT' : self && deptCode === 'MKT');
  const { data: users } = useDirectory();
  const { data: projects } = useProjectList(open && !short);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  useEffect(() => {
    if (!open) return;
    setForm(
      task
        ? {
            ...EMPTY,
            ...task,
            assignees: [task.assignee?._id || task.assignee].filter(Boolean),
            project: task.project?._id || task.project || '',
            startDate: toInputDate(task.startDate),
            deadline: toInputDate(task.deadline),
            estimatedHours: task.estimatedHours ?? '',
          }
        : { ...EMPTY, ...(short && { type: 'Content' }), ...(self && { status: 'Not Started', assignees: [user._id] }), ...defaultsRef.current }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?._id]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));

  const submit = async (e) => {
    e.preventDefault();
    const people = assignable.map((o) => o.value).filter((id) => form.assignees.includes(id));
    // Someone who left is not in the list, but keeps the task unless it is given to others.
    if (task && !people.length) people.push(...form.assignees);
    if (pick && !people.length) return toast.error('Select at least one employee');
    setBusy(true);
    const payload = {
      title: form.title, description: form.description, ...(pick ? { assignees: people } : !task && { assignees: [user._id] }), status: form.status,
      startDate: form.startDate || '', deadline: form.deadline ? `${form.deadline}T18:00:00` : '',
    };
    if (given) delete payload.status;
    if (!short) Object.assign(payload, { project: form.project || '', type: form.type, priority: form.priority, estimatedHours: form.estimatedHours === '' ? 0 : Number(form.estimatedHours), attachments: form.attachments });
    else if (!task) Object.assign(payload, { type: form.type, project: form.project || '' });
    try {
      const r = task ? await api.put(`/tasks/${task._id}`, payload) : await api.post('/tasks', payload);
      toast.success(task ? (people.length > 1 ? 'Task updated and given to everyone selected' : 'Task updated') : people.length > 1 ? `Task given to ${people.length} people` : self ? 'Task added' : 'Task assigned');
      onSaved?.(r.data);
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const assignable = userOptions(users, { department: isManager || self ? user.department?._id : undefined, code: short ? 'MKT' : development || task?.department?.code === 'DEV' ? 'DEV' : undefined });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={task ? 'Edit task' : self ? 'Add a task' : 'Assign a new task'}
      subtitle={task ? undefined : self ? (pick ? 'For yourself or your team. Your admin can see it too.' : 'It is added to your own list, and your admin can see it.') : 'The employee is notified instantly.'}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="task-form" loading={busy}>{task ? 'Save changes' : self ? 'Add task' : 'Assign task'}</Button>
        </>
      }
    >
      <form id="task-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Task title" required className="sm:col-span-2">
          <Input value={form.title} onChange={set('title')} required maxLength={200} placeholder={short ? 'e.g. Reel for the new offer' : 'e.g. Build checkout page'} autoFocus />
        </Field>
        <Field label="Description" className="sm:col-span-2">
          <Textarea rows={4} value={form.description} onChange={set('description')} placeholder="What needs to be done, acceptance criteria, links…" />
        </Field>
        {pick && <PeoplePicker className="sm:col-span-2" label={self ? 'Who will do it' : 'Assigned employees'} users={(users || []).filter((u) => assignable.some((o) => o.value === u._id))} value={form.assignees} onChange={set('assignees')} />}
        {!short && <><Field label="Project">
          <Select value={form.project} onChange={set('project')} options={(projects || []).map((p) => ({ value: p._id, label: p.name }))} placeholder="No project" />
        </Field>
        <Field label="Type">
          <Select value={form.type} onChange={set('type')} options={TASK_TYPES} />
        </Field>
        <Field label="Priority">
          <Select value={form.priority} onChange={set('priority')} options={TASK_PRIORITIES} />
        </Field></>}
        <Field label="Start date">
          <Input type="date" value={form.startDate} onChange={set('startDate')} />
        </Field>
        <Field label="Deadline">
          <Input type="date" value={form.deadline} onChange={set('deadline')} min={form.startDate || undefined} />
        </Field>
        {!short && <Field label="Estimated hours">
          <Input type="number" min="0" step="0.5" value={form.estimatedHours} onChange={set('estimatedHours')} placeholder="0" />
        </Field>}
        {!given && <Field label="Status" className={short ? 'sm:col-span-2' : undefined}>
          <Select value={form.status} onChange={set('status')} options={self ? [...new Set([form.status, ...EMPLOYEE_TASK_STATUSES.filter((s) => task || s !== 'Completed')])] : TASK_STATUSES} />
        </Field>}
        {!short && <Field label="Attachments" className="sm:col-span-2">
          <FileUpload value={form.attachments} onChange={set('attachments')} />
        </Field>}
      </form>
    </Modal>
  );
}

/** Tick one or more people. */
function PeoplePicker({ label, users, value, onChange, className }) {
  const chosen = users.filter((u) => value.includes(u._id));
  const all = users.length > 0 && chosen.length === users.length;
  const teams = new Set(users.map((u) => u.department?._id)).size;
  return (
    <fieldset className={className}>
      <div className="mb-2 flex items-center gap-3">
        <legend className="label float-left mb-0!">{label} <span className="text-red-500">*</span></legend>
        <span className="text-[12px] text-muted" aria-live="polite">{chosen.length ? `${chosen.length} selected` : 'Select one or more'}</span>
        {users.length > 1 && <button type="button" onClick={() => onChange(all ? [] : users.map((u) => u._id))} className="ml-auto min-h-8 text-[12.5px] font-bold text-brand-700 hover:underline">{all ? 'Clear all' : 'Select all'}</button>}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {users.map((u) => {
          const on = value.includes(u._id);
          return (
            <label key={u._id} className={cx('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-brand-500', on ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-300')}>
              <input type="checkbox" className="size-4 shrink-0 accent-brand-600 outline-none" checked={on} onChange={() => onChange(on ? value.filter((id) => id !== u._id) : [...value, u._id])} />
              <Avatar user={u} size={24} />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-bold text-ink">{u.name}</span>
                {teams > 1 && u.department && <span className="block truncate text-[11.5px] text-muted">{u.department.name}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {chosen.length > 1 && <p className="mt-2 text-[12px] text-muted">Each person gets their own copy, with its own status and hours.</p>}
    </fieldset>
  );
}

/** Employees who assign tasks approve their own team's work, but not their own tasks. */
export const canApprove = (user, task) => !!user?.canAssign && !!user.department && task.assignee?._id !== user._id && (task.assignee?.department?._id || task.assignee?.department) === user.department._id;

/** Task detail drawer – status updates, hours, files and comments. */
export function TaskDrawer({ taskId, onClose, onChanged }) {
  const { user, isStaff } = useAuth();
  const [task, setTask] = useState(null);
  const [comment, setComment] = useState('');
  const [hours, setHours] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!taskId) return setTask(null);
    setTask(null);
    api.get(`/tasks/${taskId}`).then((r) => {
      setTask(r.data);
      setHours(r.data.actualHours ?? '');
    }).catch((e) => {
      toast.error(errMsg(e));
      closeRef.current?.();
    });
  }, [taskId]);

  const update = async (patch, msg) => {
    setBusy(true);
    try {
      const r = await api.put(`/tasks/${task._id}`, patch);
      setTask(r.data);
      onChanged?.(r.data);
      if (msg) toast.success(msg);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const sendComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    try {
      const r = await api.post(`/tasks/${task._id}/comments`, { text: comment });
      setTask(r.data);
      setComment('');
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const remove = async () => {
    if (!(await confirm({ title: 'Delete task?', message: `"${task.title}" will be permanently deleted.`, confirmText: 'Delete' }))) return;
    try {
      await api.delete(`/tasks/${task._id}`);
      toast.success('Task deleted');
      onChanged?.(null);
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const isAssignee = task && user && task.assignee?._id === user._id;
  const isMine = task && task.assignedBy?._id === user._id && task.status !== 'Completed'; // added by them, for themselves or a teammate
  const approves = !isStaff && !!task && canApprove(user, task); // checks a teammate's work
  const statusOptions = isStaff || approves ? TASK_STATUSES : [...new Set([task?.status, ...EMPLOYEE_TASK_STATUSES])].filter(Boolean);
  const due = task ? dueInfo(task.deadline, task.status) : null;

  return (
    <>
      <Drawer
        open={!!taskId}
        onClose={onClose}
        title={task ? <span className="flex items-center gap-2"><StatusBadge status={task.status} /> <span className="truncate">Task details</span></span> : 'Task'}
        footer={
          task && isStaff ? (
            <>
              <Button variant="ghost" icon={Trash2} className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700" onClick={remove}>Delete</Button>
              <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
              {task.status === 'Under Review' && (
                <>
                  <Button variant="secondary" onClick={() => update({ status: 'In Progress' }, 'Sent back to In Progress')}>Request changes</Button>
                  <Button variant="success" onClick={() => update({ status: 'Completed' }, 'Marked completed')}>Approve & complete</Button>
                </>
              )}
            </>
          ) : isMine || (isAssignee && task.status !== 'Completed') || (approves && task.status === 'Under Review') ? (
            <>
              {isMine && <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>Edit</Button>}
              {isAssignee && task.status !== 'Completed' && <Button variant="success" disabled={busy} onClick={() => update({ status: 'Completed' }, 'Task completed')}>Mark complete</Button>}
              {approves && task.status === 'Under Review' && (
                <>
                  <Button variant="secondary" onClick={() => update({ status: 'In Progress' }, 'Sent back to In Progress')}>Request changes</Button>
                  <Button variant="success" onClick={() => update({ status: 'Completed' }, 'Marked completed')}>Approve & complete</Button>
                </>
              )}
            </>
          ) : null
        }
      >
        {!task ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : (
          <div className="space-y-6 p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="slate">{task.type}</Badge>
                <StatusBadge status={task.priority} />
                <span className={cx('text-[12.5px] font-bold', due.tone === 'danger' ? 'text-red-600' : due.tone === 'warn' ? 'text-amber-700' : 'text-muted')}>{due.label}</span>
              </div>
              <h2 className="mt-3 text-[24px] leading-tight font-bold tracking-[-0.03em]">{task.title}</h2>
              {task.description && <p className="mt-2 whitespace-pre-wrap text-[13.5px] leading-relaxed text-gray-700">{task.description}</p>}
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 well p-5 sm:grid-cols-3">
              <KeyValue label="Assigned to"><span className="flex items-center gap-2"><Avatar user={task.assignee} size={22} />{task.assignee?.name}</span></KeyValue>
              <KeyValue label="Assigned by">{task.assignedBy?.name}</KeyValue>
              <KeyValue label="Project">{task.project ? <Link className="text-brand-600 hover:underline" to={`/projects/${task.project._id}`}>{task.project.name}</Link> : null}</KeyValue>
              <KeyValue label="Department">{task.department?.name}</KeyValue>
              <KeyValue label="Assigned">{fmtDate(task.assignedDate)}</KeyValue>
              <KeyValue label="Start">{task.startDate ? fmtDate(task.startDate) : null}</KeyValue>
              <KeyValue label="Deadline">{task.deadline ? fmtDate(task.deadline) : null}</KeyValue>
              <KeyValue label="Estimated">{task.estimatedHours ? `${task.estimatedHours} h` : null}</KeyValue>
              <KeyValue label="Completed">{task.completedAt ? fmtDateTime(task.completedAt) : null}</KeyValue>
            </dl>

            {(isAssignee || isStaff || approves) && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Status" hint={!isStaff && !approves ? 'Choose "Under Review" if someone should check it first, or "Completed" when it is done.' : undefined}>
                  <Select value={task.status} disabled={busy} onChange={(e) => update({ status: e.target.value }, 'Status updated')} options={statusOptions} />
                </Field>
                {!approves && <Field label="Actual hours spent">
                  <div className="flex gap-2">
                    <Input type="number" min="0" step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} />
                    <Button variant="secondary" disabled={busy || Number(hours) === task.actualHours} onClick={() => update({ actualHours: Number(hours) || 0 }, 'Hours saved')}>Save</Button>
                  </div>
                </Field>}
              </div>
            )}

            <div>
              <h4 className="mb-2.5 text-[14px] font-bold tracking-[-0.01em]">Attachments</h4>
              {isAssignee || isStaff ? (
                <FileUpload compact value={task.attachments || []} onChange={(files) => update({ attachments: files }, 'Attachments updated')} label="Attach files" />
              ) : (
                <AttachmentList files={task.attachments} />
              )}
              {!task.attachments?.length && !(isAssignee || isStaff) && <p className="text-[12.5px] text-muted">No files.</p>}
            </div>

            <div>
              <h4 className="mb-3 flex items-center gap-2 text-[14px] font-bold tracking-[-0.01em]"><MessageSquare className="size-4 text-gray-400" /> Comments ({task.comments?.length || 0})</h4>
              <div className="space-y-3">
                {task.comments?.map((c) => (
                  <div key={c._id} className="flex gap-2.5">
                    <Avatar user={c.user} size={28} />
                    <div className="min-w-0 flex-1 well px-3.5 py-2.5">
                      <div className="flex items-center gap-2 text-[12px]"><span className="font-bold text-ink">{c.user?.name}</span><span className="text-muted">{ago(c.at)}</span></div>
                      <p className="mt-0.5 text-[13px] whitespace-pre-wrap text-gray-700">{c.text}</p>
                    </div>
                  </div>
                ))}
              </div>
              <form onSubmit={sendComment} className="mt-3 flex gap-2">
                <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a comment or update…" />
                <Button type="submit" icon={Send} variant="secondary" disabled={!comment.trim()}>Send</Button>
              </form>
            </div>
          </div>
        )}
      </Drawer>
      {(isStaff || isMine) && <TaskFormModal open={editing} onClose={() => setEditing(false)} task={task} onSaved={(t) => { setTask(t); onChanged?.(t); }} />}
    </>
  );
}

const PRIORITY_INK = { Low: 'bg-gray-400', Medium: 'bg-brand-500', High: 'bg-orange-500', Urgent: 'bg-red-600' };

/** Compact card used on boards & lists. */
export function TaskCard({ task, onOpen, showAssignee = true, status, from }) {
  const due = dueInfo(task.deadline, task.status);
  return (
    <button onClick={() => onOpen(task)} className="group w-full rounded-md bg-surface p-4 text-left shadow-soft transition-shadow duration-300 hover:shadow-card">
      <span className="flex items-center gap-2 text-[12px] font-bold text-gray-600">
        <span className={cx('diamond size-2', PRIORITY_INK[task.priority])} />{task.priority}
        <span className="font-semibold text-muted">{task.type}</span>
        {status && <StatusBadge status={task.status} className="ml-auto" />}
      </span>
      <span className="mt-2 line-clamp-2 font-display text-[14px] leading-snug font-semibold tracking-[-0.015em] text-ink group-hover:text-brand-700">{task.title}</span>
      {task.project && <span className="mt-1.5 flex items-center gap-1.5 truncate text-[12.5px] text-muted"><FolderKanban className="size-3.5 shrink-0" /> <span className="truncate">{task.project.name}</span></span>}
      <span className="mt-3 flex min-h-6 items-center justify-between gap-2">
        <span className={cx('flex items-center gap-1.5 text-[12px] font-bold', due.tone === 'danger' ? 'text-red-600' : due.tone === 'warn' ? 'text-amber-800' : 'text-muted')}>
          <CalendarClock className="size-3.5" /> {due.label}
        </span>
        {showAssignee && task.assignee && <Avatar user={task.assignee} size={24} />}
        {from && <span className="truncate text-[12px] font-bold text-brand-700">From {from}</span>}
      </span>
    </button>
  );
}
