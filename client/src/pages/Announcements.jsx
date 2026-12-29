import { useState } from 'react';
import { Megaphone, Pin, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Avatar, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, PageLoader, Textarea, cx, useConfirm } from '../components/ui';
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
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Announcements" subtitle="Company-wide news and updates" actions={isAdmin && <Button icon={Plus} onClick={() => setOpen(true)}>New announcement</Button>} />
      {loading && !data.length ? <PageLoader /> : data.length === 0 ? <Card><EmptyState icon={Megaphone} title="No announcements yet" /></Card> : (
        <div className="space-y-5">
          {data.map((a) => (
            <article key={a._id} className={cx('relative overflow-hidden rounded-xl p-6 sm:p-8', a.pinned ? 'deck' : 'card')}>
              <div className="flex items-start justify-between gap-4">
                <h2 className={cx('max-w-[24ch] font-bold tracking-[-0.035em] text-balance', a.pinned ? 'text-[28px] leading-[1.1] sm:text-[34px]' : 'text-[21px] leading-tight')}>{a.title}</h2>
                <span className="flex shrink-0 items-center gap-1">
                  {a.pinned && <span className="flex items-center gap-1.5 text-[13px] font-bold text-brand-50"><Pin className="size-4" />Pinned</span>}
                  {isAdmin && <IconButton icon={Trash2} label="Delete" className={a.pinned ? 'text-white hover:bg-white/20 hover:text-white' : 'hover:text-red-600'} onClick={() => remove(a)} />}
                </span>
              </div>
              {a.body && <p className={cx('mt-3 max-w-[68ch] text-[15px] leading-relaxed whitespace-pre-wrap', a.pinned ? 'text-brand-50' : 'text-gray-700')}>{a.body}</p>}
              <p className={cx('mt-6 flex items-center gap-2.5 text-[13px]', a.pinned ? 'text-brand-50' : 'text-muted')} title={fmtDateTime(a.createdAt)}><Avatar user={a.createdBy} size={28} /><span className="font-bold">{a.createdBy?.name}</span>{ago(a.createdAt)}</p>
            </article>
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
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" className="size-4" checked={form.pinned} onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))} /> Pin to the top of dashboards</label>
      </form>
    </Modal>
  );
}
