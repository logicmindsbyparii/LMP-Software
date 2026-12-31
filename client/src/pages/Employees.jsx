import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, KeyRound, LayoutGrid, List, Pencil, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDepartments } from '../hooks/useLookups';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Field, IconButton, Input, Modal, PageHeader, PageLoader, Table, SearchInput, Segmented, Select, UserCell, useConfirm } from '../components/ui';
import FileUpload from '../components/FileUpload';
import { tiltHandlers } from '../lib/motion';
import { DAYS, fmtDate, fmtHHMM, toInputDate } from '../lib/format';

const STATUS_TONE = { active: 'green', inactive: 'gray', 'on-leave': 'violet', terminated: 'red' };
const ROLE_LABEL = { admin: 'Super Admin', manager: 'Team Leader', employee: 'Employee' };

export default function Employees() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [view, setView] = useState('table');
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [resetAll, setResetAll] = useState(false);
  const { data: depts } = useDepartments();
  const { data, loading, error, reload } = useApi('/users', { params: { department: department || undefined, status: status || undefined }, topics: ['users', 'tasks'] });

  const list = useMemo(() => {
    if (!q) return data || [];
    const s = q.toLowerCase();
    return (data || []).filter((u) => [u.name, u.email, u.employeeId, u.designation].some((v) => v?.toLowerCase().includes(s)));
  }, [data, q]);

  const remove = async (u) => {
    if (!(await confirm({ title: `Delete ${u.name}?`, message: 'This permanently removes the employee account. Attendance and reports stay in the database. Consider setting the status to Inactive instead.', confirmText: 'Delete employee' }))) return;
    try {
      await api.delete(`/users/${u._id}`);
      toast.success('Employee deleted');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div>
      <PageHeader title="Employees" subtitle={`${data?.length ?? '—'} people, with their profiles, schedules, roles and access`} actions={isAdmin && <><Button variant="secondary" icon={KeyRound} onClick={() => setResetAll(true)}>New passwords for all</Button><Button icon={UserPlus} onClick={() => setEditing({})}>Add employee</Button></>} />
      <Card className="mb-5 flex flex-wrap items-center gap-2 p-3">
        <SearchInput value={q} onChange={setQ} placeholder="Search name, ID, email…" className="w-full sm:w-72" />
        {isAdmin && <Select value={department} onChange={(e) => setDepartment(e.target.value)} className="w-48" placeholder="All departments" options={depts.map((d) => ({ value: d._id, label: d.name }))} />}
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="w-40" placeholder="Any status" options={['active', 'inactive', 'on-leave', 'terminated']} />
        <div className="ml-auto"><Segmented value={view} onChange={setView} options={[{ value: 'table', label: 'Table', icon: List }, { value: 'grid', label: 'Cards', icon: LayoutGrid }]} /></div>
      </Card>

      {loading && !data ? <PageLoader /> : error ? <ErrorState message={error} onRetry={reload} /> : list.length === 0 ? (
        <Card><EmptyState icon={Users} title="No employees found" action={isAdmin && <Button icon={Plus} onClick={() => setEditing({})}>Add employee</Button>} /></Card>
      ) : view === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto scrollbar-thin">
            <Table>
              <thead><tr><th>Employee</th><th>ID</th><th>Department</th><th>Role</th><th>Office timing</th><th>Weekly off</th><th>Contact</th><th>Joined</th><th className="text-right">Open tasks</th><th>Status</th>{isAdmin && <th />}</tr></thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u._id} className="cursor-pointer" onClick={() => navigate(`/employees/${u._id}`)}>
                    <td><UserCell user={u} /></td>
                    <td className="tabular text-[12.5px] text-muted">{u.employeeId}</td>
                    <td>{u.department?.name || '—'}</td>
                    <td><Badge tone={u.role === 'admin' ? 'navy' : u.role === 'manager' ? 'violet' : 'gray'}>{ROLE_LABEL[u.role]}</Badge>{u.role === 'employee' && u.canAssign && <Badge tone="blue" className="ml-1.5">Assigns tasks</Badge>}</td>
                    <td className="whitespace-nowrap tabular">{fmtHHMM(u.schedule?.start)} – {fmtHHMM(u.schedule?.end)}</td>
                    <td className="text-muted">{(u.weeklyOff || []).map((d) => DAYS[d].slice(0, 3)).join(', ') || '—'}</td>
                    <td className="text-[12.5px]"><div>{u.email}</div><div className="text-muted">{u.phone || ''}</div></td>
                    <td className="whitespace-nowrap text-muted">{fmtDate(u.joiningDate)}</td>
                    <td className="text-right tabular">{u.openTasks}</td>
                    <td><Badge tone={STATUS_TONE[u.status]} dot>{u.status[0].toUpperCase() + u.status.slice(1).replace("-", " ")}</Badge></td>
                    {isAdmin && (
                      <td onClick={(e) => e.stopPropagation()} className="whitespace-nowrap text-right">
                        <IconButton icon={Pencil} label="Edit" onClick={() => setEditing(u)} />
                        <IconButton icon={KeyRound} label="Reset password" onClick={() => setResetting(u)} />
                        <IconButton icon={Trash2} label="Delete" className="hover:text-red-600" onClick={() => remove(u)} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((u) => (
            <button key={u._id} {...tiltHandlers} onClick={() => navigate(`/employees/${u._id}`)} className="card tilt relative flex flex-col overflow-hidden text-left hover:shadow-lift">
              <span className="block h-6 w-full shrink-0" />
              <span className="flex w-full items-start justify-between px-5">
                <span className="nm-raised rounded-full p-2"><Avatar user={u} size={64} /></span>
                <Badge tone={STATUS_TONE[u.status]} dot>{u.status[0].toUpperCase() + u.status.slice(1).replace("-", " ")}</Badge>
              </span>
              <span className="block px-5 pt-3">
                <span className="block font-display text-[18px] font-bold tracking-[-0.03em]">{u.name}</span>
                <span className="block text-[13px] text-muted">{u.designation || ROLE_LABEL[u.role]}</span>
              </span>
              <span className="mt-4 grid w-full grid-cols-2 gap-x-3 gap-y-3 border-t border-line px-5 py-4 text-[13px]">
                {[['Department', u.department?.name || 'None'], ['Employee ID', u.employeeId], ['Shift', `${fmtHHMM(u.schedule?.start)} – ${fmtHHMM(u.schedule?.end)}`], ['Open tasks', u.openTasks]].map(([k, v]) => (
                  <span key={k} className="min-w-0"><span className="block text-[12px] text-muted">{k}</span><span className="block truncate font-bold tabular" title={String(v)}>{v}</span></span>
                ))}
              </span>
              {u.role !== 'employee' && <span className="px-5 pb-4"><Badge tone="violet">{ROLE_LABEL[u.role]}</Badge></span>}
            </button>
          ))}
        </div>
      )}
      {isAdmin && <EmployeeFormModal user={editing} onClose={() => setEditing(null)} />}
      {isAdmin && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}
      {isAdmin && <ResetAllModal open={resetAll} onClose={() => setResetAll(false)} />}
    </div>
  );
}

const EMPTY = { name: '', employeeId: '', email: '', password: '', role: 'employee', canAssign: false, canSetTimes: false, adminAlerts: false, department: '', designation: '', phone: '', avatar: '', joiningDate: toInputDate(new Date()), schedule: { start: '11:00', end: '18:00' }, weeklyOff: [0], status: 'active' };

export function EmployeeFormModal({ user, onClose, onSaved }) {
  const { user: me } = useAuth();
  const { data: depts } = useDepartments();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const isEdit = !!user?._id;

  useEffect(() => {
    if (!user) return;
    setForm(user._id ? { ...EMPTY, ...user, password: '', department: user.department?._id || '', joiningDate: toInputDate(user.joiningDate), schedule: { ...EMPTY.schedule, ...user.schedule } } : EMPTY);
  }, [user]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e?.target ? e.target.value : e }));
  const setSched = (k) => (e) => setForm((f) => ({ ...f, schedule: { ...f.schedule, [k]: e.target.value } }));
  const toggleDay = (d) => setForm((f) => ({ ...f, weeklyOff: f.weeklyOff.includes(d) ? f.weeklyOff.filter((x) => x !== d) : [...f.weeklyOff, d].sort() }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { ...form };
    if (isEdit) delete body.password;
    ['_id', 'openTasks', 'createdAt', 'updatedAt', 'lastLogin', '__v'].forEach((k) => delete body[k]);
    try {
      const r = isEdit ? await api.put(`/users/${user._id}`, body) : await api.post('/users', body);
      toast.success(isEdit ? 'Employee updated' : `${r.data.name} added – share their login details`);
      onSaved?.(r.data);
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!user} onClose={onClose} size="lg" title={isEdit ? `Edit ${user.name}` : 'Add employee'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="emp-form" loading={busy}>{isEdit ? 'Save changes' : 'Create employee'}</Button></>}>
      <form id="emp-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="flex items-center gap-4 sm:col-span-2">
          <Avatar user={form} size={56} />
          <div className="flex-1"><FileUpload compact multiple={false} accept="image/*" label="Upload profile picture" value={[]} onChange={(f) => setForm((x) => ({ ...x, avatar: f[0]?.url || x.avatar }))} /></div>
          {form.avatar && <Button size="sm" variant="ghost" onClick={() => setForm((x) => ({ ...x, avatar: '' }))}>Remove</Button>}
        </div>
        <Field label="Full name" required><Input value={form.name} onChange={set('name')} required /></Field>
        <Field label="Employee ID" required><Input value={form.employeeId} onChange={set('employeeId')} required placeholder="EMP009" className="uppercase" /></Field>
        <Field label="Email (login)" required><Input type="email" value={form.email} onChange={set('email')} required /></Field>
        {!isEdit ? <Field label="Initial password" required hint="At least 8 characters"><Input type="text" value={form.password} onChange={set('password')} required minLength={8} /></Field> : <Field label="Contact number"><Input value={form.phone || ''} onChange={set('phone')} /></Field>}
        {!isEdit && <Field label="Contact number"><Input value={form.phone || ''} onChange={set('phone')} /></Field>}
        <Field label="Department"><Select value={form.department} onChange={set('department')} placeholder="No department" options={depts.map((d) => ({ value: d._id, label: d.name }))} /></Field>
        <Field label="Designation"><Input value={form.designation || ''} onChange={set('designation')} placeholder="Frontend Developer" /></Field>
        <Field label="Role / permissions" hint="Team leaders manage their own department">
          <Select value={form.role} onChange={set('role')} disabled={isEdit && user._id === me._id} options={[{ value: 'employee', label: 'Employee' }, { value: 'manager', label: 'Team Leader / Manager' }, { value: 'admin', label: 'Super Admin' }]} />
        </Field>
        <Field label="Joining date"><Input type="date" value={form.joiningDate} onChange={set('joiningDate')} /></Field>
        <Field label="Employment status"><Select value={form.status} onChange={set('status')} options={['active', 'inactive', 'on-leave', 'terminated']} /></Field>
        <Field label="Office start time" required><Input type="time" value={form.schedule.start} onChange={setSched('start')} required /></Field>
        <Field label="Office end time" required><Input type="time" value={form.schedule.end} onChange={setSched('end')} required /></Field>
        {form.role === 'employee' && (
          <label className="flex items-center gap-2.5 text-[14px] font-semibold sm:col-span-2">
            <input type="checkbox" checked={!!form.canAssign} onChange={(e) => setForm((f) => ({ ...f, canAssign: e.target.checked }))} className="size-4" />
            Can assign tasks to their own team
          </label>
        )}
        {form.role !== 'admin' && (
          <label className="flex items-center gap-2.5 text-[14px] font-semibold sm:col-span-2">
            <input type="checkbox" checked={!!form.canSetTimes} onChange={(e) => setForm((f) => ({ ...f, canSetTimes: e.target.checked }))} className="size-4" />
            Can set half days and check out people who forgot
          </label>
        )}
        {form.role !== 'admin' && (
          <label className="flex items-center gap-2.5 text-[14px] font-semibold sm:col-span-2">
            <input type="checkbox" checked={!!form.adminAlerts} onChange={(e) => setForm((f) => ({ ...f, adminAlerts: e.target.checked }))} className="size-4" />
            Gets every notification the admin gets
          </label>
        )}
        <div className="sm:col-span-2">
          <span className="label">Weekly off</span>
          <div className="flex flex-wrap gap-1.5">
            {DAYS.map((d, i) => (
              <button type="button" key={d} onClick={() => toggleDay(i)} className="chip" data-on={!!form.weeklyOff.includes(i)}>{d.slice(0, 3)}</button>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}

function ResetPasswordModal({ user, onClose }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post(`/users/${user._id}/reset-password`, { password });
      toast.success('Password reset');
      setPassword('');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!user} onClose={onClose} size="sm" title="Reset password" subtitle={user?.name} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="pw-form" loading={busy}>Reset</Button></>}>
      <form id="pw-form" onSubmit={submit}><Field label="New password" hint="At least 8 characters. Share it with the employee securely."><Input value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required /></Field></form>
    </Modal>
  );
}

/** Gives every employee a new simple password and shows the list once. */
function ResetAllModal({ open, onClose }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    if (busy) return;
    setList(null);
    onClose();
  };
  const run = async () => {
    setBusy(true);
    try {
      setList((await api.post('/users/reset-all-passwords')).data);
      toast.success('New passwords are set');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  const copy = (text, label) => navigator.clipboard.writeText(text).then(() => toast.success(label)).catch(() => toast.error('Could not copy. Select the text instead.'));
  const line = (u) => `${u.name}\nLogin: ${u.email}\nPassword: ${u.password}`;
  return (
    <Modal
      open={open}
      onClose={close}
      title="New passwords for all employees"
      subtitle={list ? 'Copy these now. They are not shown again.' : 'Admin accounts are not changed'}
      footer={list ? <><Button variant="secondary" icon={Copy} onClick={() => copy(list.map(line).join('\n\n'), 'All copied')}>Copy all</Button><Button onClick={close}>Done</Button></> : <><Button variant="secondary" onClick={close}>Cancel</Button><Button loading={busy} onClick={run}>Set new passwords</Button></>}
    >
      {list ? (
        <Table>
          <thead><tr><th>Employee</th><th>Login</th><th>New password</th><th /></tr></thead>
          <tbody>
            {list.map((u) => (
              <tr key={u._id}>
                <td className="font-bold">{u.name}</td>
                <td>{u.email}</td>
                <td className="font-mono font-bold">{u.password}</td>
                <td className="text-right"><IconButton icon={Copy} label={`Copy ${u.name}'s login`} onClick={() => copy(line(u), `${u.name}'s login copied`)} /></td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : (
        <p className="text-[14.5px]">Every employee gets a new password with their name and random numbers. Their current passwords stop working. You will see the list once, so you can send each person theirs.</p>
      )}
    </Modal>
  );
}
