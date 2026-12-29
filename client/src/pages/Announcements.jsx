import { useState } from 'react';
import { Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Avatar, Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, PageLoader, Textarea, useConfirm } from '../components/ui';
import { ago, fmtDateTime } from '../lib/format';

export default function Announcements() {
  const { isAdmin } = useAuth();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const { data, loading } = useApi('/announcements', { topics: ['announcements'], initial: [] });

  const remove = async (a) => {
    if (!(await confirm({ title: 'Delete announcement?', message: a.title, confirmText: 'Delete' }))) return;
    try {
      await api.delete(`/announcements/${a._id}`);
      toast.success('Deleted');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Announcements" subtitle="Company-wide news and updates" actions={isAdmin && <Button icon={Plus} onClick={() => setOpen(true)}>New announcement</Button>} />
      {loading && !data.length ? <PageLoader /> : data.length === 0 ? <Card><EmptyState icon={Megaphone} title="No announcements yet" /></Card> : (
        <div className="space-y-4">
          {data.map((a) => (
            <Card key={a._id} className="p-5">
              <div className="flex items-start gap-3">
                <Avatar user={a.createdBy} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{a.title}</h3>{a.pinned && <Badge tone="navy"><Pin className="size-3" />Pinned</Badge>}</div>
                  <p className="text-[12px] text-muted" title={fmtDateTime(a.createdAt)}>{a.createdBy?.name} · {ago(a.createdAt)}</p>
                  {a.body && <p className="mt-3 text-[13.5px] leading-relaxed whitespace-pre-wrap text-gray-700">{a.body}</p>}
                </div>
                {isAdmin && <IconButton icon={Trash2} label="Delete" className="hover:text-red-600" onClick={() => remove(a)} />}
              </div>
            </Card>
          ))}
        </div>
      )}
      <NewAnnouncement open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function NewAnnouncement({ open, onClose }) {
  const [form, setForm] = useState({ title: '', body: '', pinned: false });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/announcements', form);
      toast.success('Announcement posted – everyone has been notified');
      setForm({ title: '', body: '', pinned: false });
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="New announcement" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="ann-form" loading={busy}>Post & notify everyone</Button></>}>
      <form id="ann-form" onSubmit={submit} className="space-y-4">
        <Field label="Title" required><Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required /></Field>
        <Field label="Message"><Textarea rows={6} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} /></Field>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4 accent-navy-800" checked={form.pinned} onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))} /> Pin to the top of dashboards</label>
      </form>
    </Modal>
  );
}
