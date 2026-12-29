import { useEffect, useState } from 'react';
import { Network, Pencil, Plus, Trash2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useDepartments, useDirectory } from '../hooks/useLookups';
import { Avatar, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, PageLoader, Select, Textarea, useConfirm } from '../components/ui';
import { SERIES } from '../lib/constants';

export default function Departments() {
  const { data, loading } = useDepartments();
  const [editing, setEditing] = useState(null);
  const confirm = useConfirm();

  const remove = async (d) => {
    if (!(await confirm({ title: `Delete ${d.name}?`, message: 'Departments can only be deleted once they have no members.', confirmText: 'Delete' }))) return;
    try {
      await api.delete(`/departments/${d._id}`);
      toast.success('Department deleted');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div>
      <PageHeader title="Departments" subtitle="Organise teams. Codes DEV and MKT power the Development and Marketing dashboards." actions={<Button icon={Plus} onClick={() => setEditing({})}>New department</Button>} />
      {loading && !data.length ? <PageLoader /> : data.length === 0 ? <Card><EmptyState icon={Network} title="No departments" /></Card> : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.map((d) => (
            <Card key={d._id} className="flex flex-col overflow-hidden">
              <div className="relative flex items-start justify-between p-5 text-white" style={{ background: `linear-gradient(150deg, ${d.color}, color-mix(in oklab, ${d.color}, #062338 48%))` }}>
                <span className="figure text-[44px] leading-none">{d.code}</span>
                <span className="flex gap-1">
                  <IconButton icon={Pencil} label="Edit" className="text-white hover:bg-white/20 hover:text-white" onClick={() => setEditing(d)} />
                  <IconButton icon={Trash2} label="Delete" className="text-white hover:bg-white/20 hover:text-white" onClick={() => remove(d)} />
                </span>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h3 className="text-[19px] font-bold tracking-[-0.03em]">{d.name}</h3>
                <p className="mt-1 line-clamp-2 text-[13.5px] text-muted">{d.description || 'No description'}</p>
                <div className="mt-auto flex items-center justify-between gap-3 pt-6 text-[13px] font-bold">
                  <span className="flex items-center gap-2"><Users className="size-4 text-brand-500" />{d.memberCount} member{d.memberCount === 1 ? '' : 's'}</span>
                  {d.head ? <span className="flex items-center gap-2"><Avatar user={d.head} size={26} />{d.head.name} <span className="font-medium text-muted">leads</span></span> : <span className="font-medium text-muted">No head assigned</span>}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <DepartmentModal dept={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function DepartmentModal({ dept, onClose }) {
  const { data: users } = useDirectory();
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (dept) setForm({ name: '', code: '', description: '', color: SERIES[0], ...dept, head: dept.head?._id || '' });
  }, [dept]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (dept._id) await api.put(`/departments/${dept._id}`, form);
      else await api.post('/departments', form);
      toast.success('Department saved');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!dept} onClose={onClose} title={dept?._id ? 'Edit department' : 'New department'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="dept-form" loading={busy}>Save</Button></>}>
      <form id="dept-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required><Input value={form.name || ''} onChange={set('name')} required /></Field>
        <Field label="Code" required hint="Short, e.g. DEV, MKT, HR"><Input value={form.code || ''} onChange={set('code')} required maxLength={8} className="uppercase" /></Field>
        <Field label="Department head"><Select value={form.head || ''} onChange={set('head')} placeholder="None" options={users.filter((u) => u.role !== 'admin').map((u) => ({ value: u._id, label: u.name }))} /></Field>
        <Field label="Colour">
          <div className="flex flex-wrap gap-2 pt-1">{[...new Set([...SERIES, dept?.color].filter(Boolean))].map((c) => <button type="button" key={c} onClick={() => setForm((f) => ({ ...f, color: c }))} className={`size-7 rounded-md ${form.color === c ? 'ring-2 ring-brand-900 ring-offset-2' : ''}`} style={{ background: c }} aria-label={c} />)}</div>
        </Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={form.description || ''} onChange={set('description')} /></Field>
      </form>
    </Modal>
  );
}
