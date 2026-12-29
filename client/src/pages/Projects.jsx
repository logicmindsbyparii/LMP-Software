import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarClock, FolderKanban, Plus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDepartments, useDirectory } from '../hooks/useLookups';
import { AvatarStack, Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Progress, SearchInput, Select, StatusBadge, Tabs, Textarea, cx } from '../components/ui';
import FileUpload from '../components/FileUpload';
import { PROJECT_CATEGORIES, PROJECT_STATUSES } from '../lib/constants';
import { dueInfo, fmtDate, toInputDate } from '../lib/format';

export default function Projects() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('Active');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState(params.get('new') ? {} : null);
  const { data, loading, error, reload } = useApi('/projects', { topics: ['projects', 'tasks'] });

  useEffect(() => {
    if (params.get('new')) setParams({}, { replace: true });
  }, [params, setParams]);

  const list = useMemo(() => {
    let l = data || [];
    if (category) l = l.filter((p) => p.category === category);
    if (q) {
      const s = q.toLowerCase();
      l = l.filter((p) => p.name.toLowerCase().includes(s) || p.client?.toLowerCase().includes(s));
    }
    return l;
  }, [data, q, category]);

  const shown = tab === 'All' ? list : list.filter((p) => p.status === tab);
  const tabs = ['Active', 'Upcoming', 'Pending', 'On Hold', 'Completed', 'All'].map((s) => ({ value: s, label: s === 'All' ? 'All projects' : s, count: s === 'All' ? list.length : list.filter((p) => p.status === s).length }));

  return (
    <div>
      <PageHeader
        title="Projects"
        subtitle="Every client project, its team, progress and deadline"
        actions={isAdmin && <Button icon={Plus} onClick={() => setEditing({})}>New project</Button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput value={q} onChange={setQ} placeholder="Search project or client…" className="w-full sm:w-72" />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-56" placeholder="All categories" options={PROJECT_CATEGORIES} />
      </div>
      <div className="mb-5"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>

      {loading && !data ? (
        <PageLoader />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : shown.length === 0 ? (
        <Card><EmptyState icon={FolderKanban} title={`No ${tab === 'All' ? '' : tab.toLowerCase()} projects`} action={isAdmin && <Button icon={Plus} onClick={() => setEditing({})}>Create project</Button>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((p) => <ProjectCard key={p._id} p={p} />)}
        </div>
      )}
      {isAdmin && <ProjectFormModal project={editing} onClose={() => setEditing(null)} onSaved={() => reload(true)} />}
    </div>
  );
}

function ProjectCard({ p }) {
  const due = dueInfo(p.deadline, p.status === 'Completed' ? 'Completed' : '');
  return (
    <Link to={`/projects/${p._id}`} className="card group flex flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-navy-200 hover:shadow-pop">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium tracking-wide text-muted uppercase">{p.category}</p>
          <h3 className="mt-1 truncate text-[15.5px] font-semibold group-hover:text-navy-800">{p.name}</h3>
          <p className="truncate text-[12.5px] text-muted">{p.client || 'Internal'}</p>
        </div>
        <StatusBadge status={p.status} />
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-[12px]"><span className="text-muted">Progress</span><span className="font-semibold tabular">{p.progress}%</span></div>
        <Progress value={p.progress} tone={p.status === 'Completed' ? 'green' : p.taskStats.overdue ? 'amber' : 'navy'} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        {[['Tasks', `${p.taskStats.completed}/${p.taskStats.total}`], ['Active', p.taskStats.inProgress], ['Overdue', p.taskStats.overdue]].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-gray-50 py-1.5">
            <div className={cx('text-[14px] font-semibold tabular', k === 'Overdue' && v > 0 && 'text-red-600')}>{v}</div>
            <div className="text-[11px] text-muted">{k}</div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
        <AvatarStack users={p.members} max={4} size={26} />
        <span className={cx('flex items-center gap-1 text-[12px] font-medium', due.tone === 'danger' ? 'text-red-600' : due.tone === 'warn' ? 'text-amber-700' : 'text-muted')}>
          <CalendarClock className="size-3.5" /> {p.deadline ? due.label : 'No deadline'}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {(p.departments || []).map((d) => <Badge key={d._id} tone="slate">{d.name}</Badge>)}
      </div>
    </Link>
  );
}

const EMPTY = { name: '', client: '', description: '', category: 'Website Development', departments: [], members: [], lead: '', startDate: '', deadline: '', budget: '', status: 'Active', autoProgress: true, progress: 0, documents: [] };

export function ProjectFormModal({ project, onClose, onSaved }) {
  const { isAdmin } = useAuth();
  const { data: users } = useDirectory();
  const { data: depts } = useDepartments();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const isEdit = !!project?._id;

  useEffect(() => {
    if (!project) return;
    setForm(project._id ? {
      ...EMPTY, ...project,
      departments: (project.departments || []).map((d) => d._id || d),
      members: (project.members || []).map((m) => m._id || m),
      lead: project.lead?._id || project.lead || '',
      startDate: toInputDate(project.startDate), deadline: toInputDate(project.deadline), budget: project.budget ?? '',
    } : EMPTY);
  }, [project]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }));
  const toggle = (k, id) => setForm((f) => ({ ...f, [k]: f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id] }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const payload = isAdmin
      ? { ...form, lead: form.lead || '', budget: form.budget === '' ? '' : Number(form.budget), progress: Number(form.progress) || 0, startDate: form.startDate || '', deadline: form.deadline ? `${form.deadline}T18:00:00` : '' }
      : { status: form.status, autoProgress: form.autoProgress, progress: Number(form.progress) || 0, documents: form.documents, members: form.members };
    delete payload.taskStats; delete payload.tasks; delete payload._id; delete payload.createdBy;
    try {
      const r = isEdit ? await api.put(`/projects/${project._id}`, payload) : await api.post('/projects', payload);
      toast.success(isEdit ? 'Project updated' : 'Project created');
      onSaved?.(r.data);
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const people = users.filter((u) => u.role !== 'admin');
  const disabled = !isAdmin;

  return (
    <Modal
      open={!!project}
      onClose={onClose}
      size="lg"
      title={isEdit ? 'Edit project' : 'New project'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="project-form" loading={busy}>{isEdit ? 'Save changes' : 'Create project'}</Button></>}
    >
      <form id="project-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Project name" required><Input value={form.name} onChange={set('name')} required disabled={disabled} /></Field>
        <Field label="Client name"><Input value={form.client} onChange={set('client')} disabled={disabled} /></Field>
        <Field label="Category"><Select value={form.category} onChange={set('category')} options={PROJECT_CATEGORIES} disabled={disabled} /></Field>
        <Field label="Status"><Select value={form.status} onChange={set('status')} options={PROJECT_STATUSES} /></Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={3} value={form.description} onChange={set('description')} disabled={disabled} /></Field>
        <Field label="Start date"><Input type="date" value={form.startDate} onChange={set('startDate')} disabled={disabled} /></Field>
        <Field label="Deadline"><Input type="date" value={form.deadline} min={form.startDate || undefined} onChange={set('deadline')} disabled={disabled} /></Field>
        <Field label="Budget (optional)"><Input type="number" min="0" value={form.budget} onChange={set('budget')} disabled={disabled} placeholder="₹" /></Field>
        <Field label="Project lead"><Select value={form.lead} onChange={set('lead')} placeholder="None" options={people.map((u) => ({ value: u._id, label: u.name }))} disabled={disabled} /></Field>
        <div className="sm:col-span-2">
          <span className="label">Assigned departments</span>
          <div className="flex flex-wrap gap-2">
            {depts.map((d) => (
              <button type="button" key={d._id} disabled={disabled} onClick={() => toggle('departments', d._id)} className={cx('rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors', form.departments.includes(d._id) ? 'border-navy-700 bg-navy-900 text-white' : 'border-line bg-white text-gray-700 hover:border-gray-300')}>
                {d.name}
              </button>
            ))}
          </div>
        </div>
        <div className="sm:col-span-2">
          <span className="label"><Users className="mr-1 inline size-3.5" />Assigned employees ({form.members.length})</span>
          <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-lg border border-line p-2 scrollbar-thin">
            {people.map((u) => (
              <button type="button" key={u._id} onClick={() => toggle('members', u._id)} className={cx('rounded-full border px-3 py-1 text-[12.5px] transition-colors', form.members.includes(u._id) ? 'border-[#257de0] bg-blue-50 font-medium text-blue-800' : 'border-line text-gray-700 hover:border-gray-300')}>
                {u.name}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={form.autoProgress} onChange={set('autoProgress')} className="size-4 accent-navy-800" />
            Calculate progress automatically from completed tasks
          </label>
        </div>
        {!form.autoProgress && (
          <Field label={`Manual progress: ${form.progress}%`} className="sm:col-span-2">
            <input type="range" min="0" max="100" step="5" value={form.progress} onChange={set('progress')} className="w-full accent-navy-800" />
          </Field>
        )}
        <Field label="Project documents" className="sm:col-span-2"><FileUpload value={form.documents} onChange={set('documents')} /></Field>
      </form>
    </Modal>
  );
}
