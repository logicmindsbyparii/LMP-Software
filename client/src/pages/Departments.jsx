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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((d) => (
            <Card key={d._id} className="p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-10 items-center justify-center rounded-lg text-[13px] font-bold text-white" style={{ background: d.color }}>{d.code}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">{d.name}</h3>
                  <p className="line-clamp-2 text-[12.5px] text-muted">{d.description || 'No description'}</p>
                </div>
                <IconButton icon={Pencil} label="Edit" onClick={() => setEditing(d)} />
                <IconButton icon={Trash2} label="Delete" className="hover:text-red-600" onClick={() => remove(d)} />
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[12.5px]">
                <span className="flex items-center gap-1.5 text-gray-600"><Users className="size-4" />{d.memberCount} member{d.memberCount === 1 ? '' : 's'}</span>
                {d.head ? <span className="flex items-center gap-1.5"><Avatar user={d.head} size={20} />{d.head.name} (head)</span> : <span className="text-muted">No head assigned</span>}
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
          <div className="flex gap-1.5 pt-1">{SERIES.map((c) => <button type="button" key={c} onClick={() => setForm((f) => ({ ...f, color: c }))} className={`size-7 rounded-full ${form.color === c ? 'ring-2 ring-navy-800 ring-offset-2' : ''}`} style={{ background: c }} aria-label={c} />)}</div>
        </Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={form.description || ''} onChange={set('description')} /></Field>
      </form>
    </Modal>
  );
}
