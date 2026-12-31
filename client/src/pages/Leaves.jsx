import { useState } from 'react';
import { Check, Plane, Plus, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { differenceInCalendarDays } from 'date-fns';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Table, Select, StatusBadge, Tabs, Textarea, UserCell, useConfirm } from '../components/ui';
import { LEAVE_TYPES } from '../lib/constants';
import { ago, dateKey, fmtDate, keyToDate } from '../lib/format';

const days = (l) => differenceInCalendarDays(keyToDate(l.to), keyToDate(l.from)) + 1;

export default function Leaves() {
  const { user, isStaff, isAdmin } = useAuth();
  const [tab, setTab] = useState(isStaff ? 'pending' : 'all');
  const [requesting, setRequesting] = useState(false);
  const [reviewing, setReviewing] = useState(null);
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi('/leaves', { topics: ['leaves'], initial: [] });

  const shown = tab === 'all' ? data : tab === 'mine' ? data.filter((l) => l.user?._id === user._id) : data.filter((l) => l.status === tab);
  const tabs = [
    ...(isStaff ? [{ value: 'pending', label: 'Pending approval', count: data.filter((l) => l.status === 'pending').length }] : []),
    { value: 'all', label: isStaff ? 'All requests' : 'My requests', count: data.length },
    ...(isStaff && !isAdmin ? [{ value: 'mine', label: 'My requests' }] : []),
    { value: 'approved', label: 'Approved' },
    { value: 'rejected', label: 'Rejected' },
  ];

  const cancel = async (l) => {
    if (!(await confirm({ title: 'Cancel leave request?', message: `${fmtDate(l.from)} → ${fmtDate(l.to)}`, confirmText: 'Cancel request' }))) return;
    try {
      await api.delete(`/leaves/${l._id}`);
      toast.success('Leave cancelled');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div>
      <PageHeader title="Leaves" subtitle={isStaff ? 'Review and approve leave requests' : 'Request time off and track approvals'} actions={!isAdmin && <Button icon={Plus} onClick={() => setRequesting(true)}>Request leave</Button>} />
      <div className="mb-5"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>
      {tab === 'pending' && shown.length > 0 ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{shown.map((l) => <PendingCard key={l._id} l={l} own={l.user?._id === user._id} onReview={(status) => setReviewing({ leave: l, status })} onCancel={() => cancel(l)} />)}</div>
      ) : (
      <Card>
        {loading && !data.length ? <PageLoader /> : error ? <ErrorState message={error} onRetry={reload} /> : shown.length === 0 ? <EmptyState icon={Plane} title="No leave requests here" /> : (
          <div className="overflow-x-auto scrollbar-thin">
            <Table>
              <thead><tr><th>Employee</th><th>Type</th><th>Dates</th><th className="text-right">Days</th><th>Reason</th><th>Status</th><th /></tr></thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l._id}>
                    <td><UserCell user={l.user} sub={`requested ${ago(l.createdAt)}`} /></td>
                    <td className="capitalize">{l.type.replace(/-/g, ' ')}</td>
                    <td className="whitespace-nowrap">{fmtDate(l.from, 'd MMM yyyy')}{l.to !== l.from && ` to ${fmtDate(l.to, 'd MMM yyyy')}`}</td>
                    <td className="text-right tabular">{days(l)}</td>
                    <td className="max-w-[280px]"><p className="line-clamp-2 text-[12.5px] text-gray-700">{l.reason}</p>{l.reviewNote && <p className="mt-0.5 text-[12px] text-muted">Note: {l.reviewNote}</p>}</td>
                    <td><StatusBadge status={l.status} />{l.reviewedBy && <div className="mt-0.5 text-[12px] text-muted">by {l.reviewedBy.name}</div>}</td>
                    <td className="text-right whitespace-nowrap">
                      {isStaff && l.status === 'pending' && l.user?._id !== user._id && (
                        <div className="flex justify-end gap-1.5">
                          <Button size="sm" variant="secondary" icon={X} onClick={() => setReviewing({ leave: l, status: 'rejected' })}>Reject</Button>
                          <Button size="sm" variant="success" icon={Check} onClick={() => setReviewing({ leave: l, status: 'approved' })}>Approve</Button>
                        </div>
                      )}
                      {l.user?._id === user._id && l.status === 'pending' && <Button size="sm" variant="ghost" onClick={() => cancel(l)}>Cancel</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </Card>
      )}
      <RequestModal open={requesting} onClose={() => setRequesting(false)} />
      <ReviewModal review={reviewing} onClose={() => setReviewing(null)} />
    </div>
  );
}

function DayBlock({ d, label }) {
  return (
    <div className="flex-1 well px-4 py-3">
      <p className="text-[12px] font-semibold text-muted">{label}</p>
      <p className="figure mt-1 text-[28px] leading-none">{fmtDate(d, 'dd')} <span className="text-[17px]">{fmtDate(d, 'MMM')}</span></p>
      <p className="mt-1.5 text-[12.5px] text-muted">{fmtDate(d, 'EEEE')}</p>
    </div>
  );
}

function PendingCard({ l, own, onReview, onCancel }) {
  const n = days(l);
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <UserCell user={l.user} sub={`Requested ${ago(l.createdAt)}`} />
        <span className="figure text-right text-[17px] whitespace-nowrap">{n} day{n === 1 ? '' : 's'}</span>
      </div>
      <div className="mt-4 flex items-stretch gap-2"><DayBlock label="From" d={l.from} /><DayBlock label="To" d={l.to} /></div>
      <p className="mt-4 text-[13.5px] text-gray-700"><span className="font-bold text-ink capitalize">{l.type.replace(/-/g, ' ')} leave.</span> {l.reason}</p>
      <div className="mt-auto flex gap-2 pt-5">
        {own ? <Button variant="secondary" className="flex-1" onClick={onCancel}>Cancel request</Button> : (
          <>
            <Button variant="secondary" icon={X} className="flex-1" onClick={() => onReview('rejected')}>Reject</Button>
            <Button variant="success" icon={Check} className="flex-1" onClick={() => onReview('approved')}>Approve</Button>
          </>
        )}
      </div>
    </Card>
  );
}

function RequestModal({ open, onClose }) {
  const [form, setForm] = useState({ type: 'casual', from: dateKey(), to: dateKey(), reason: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'from' && e.target.value > f.to ? { to: e.target.value } : {}) }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/leaves', form);
      toast.success('Leave requested – your manager has been notified');
      setForm({ type: 'casual', from: dateKey(), to: dateKey(), reason: '' });
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Request leave" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="leave-form" loading={busy}>Send request</Button></>}>
      <form id="leave-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Leave type" className="sm:col-span-2"><Select value={form.type} onChange={set('type')} options={LEAVE_TYPES.map((t) => ({ value: t, label: t.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) }))} /></Field>
        <Field label="From" required><Input type="date" value={form.from} onChange={set('from')} required /></Field>
        <Field label="To" required><Input type="date" value={form.to} min={form.from} onChange={set('to')} required /></Field>
        {form.from && form.to && form.to >= form.from && (
          <p className="well px-4 py-3 text-[14px] font-semibold sm:col-span-2">
            {fmtDate(form.from, 'd MMMM yyyy')}{form.to !== form.from && ` to ${fmtDate(form.to, 'd MMMM yyyy')}`}: {days(form)} day{days(form) === 1 ? '' : 's'}
          </p>
        )}
        <Field label="Reason" required className="sm:col-span-2"><Textarea rows={3} value={form.reason} onChange={set('reason')} required /></Field>
      </form>
    </Modal>
  );
}

function ReviewModal({ review, onClose }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api.put(`/leaves/${review.leave._id}/review`, { status: review.status, reviewNote: note });
      toast.success(`Leave ${review.status}`);
      setNote('');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!review} onClose={onClose} size="sm" title={review?.status === 'approved' ? 'Approve leave' : 'Reject leave'} subtitle={review && `${review.leave.user?.name} · ${fmtDate(review.leave.from)} → ${fmtDate(review.leave.to)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={review?.status === 'approved' ? 'success' : 'danger'} onClick={submit} loading={busy}>{review?.status === 'approved' ? 'Approve' : 'Reject'}</Button></>}>
      <Field label="Note to employee (optional)"><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}
