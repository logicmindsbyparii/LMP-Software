import { useEffect, useState } from 'react';
import { BadgeCheck, CalendarRange, ChevronLeft, ChevronRight, Clapperboard, Hourglass, Image, ListTodo, Megaphone, Plus, Search, Sparkles, Trash2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDirectory, useProjectList, userOptions } from '../hooks/useLookups';
import { Avatar, Badge, Button, Card, CardHeader, Drawer, EmptyState, ErrorState, Field, IconButton, Input, Modal, PageHeader, PageLoader, Table, Progress, Select, StatCard, StatGrid, StatusBadge, Tabs, Textarea, cx, useConfirm } from '../components/ui';
import { Dial } from '../components/Dial';
import TeamNow from '../components/TeamNow';
import { TaskDrawer, TaskFormModal } from '../components/TaskViews';
import { Bars } from '../components/charts';
import { shiftMonth } from '../components/AttendanceCalendar';
import { APPROVALS, CONTENT_STATUSES, CONTENT_TYPES, SERIES } from '../lib/constants';
import { dueInfo, fmtDate, keyToDate, monthKey } from '../lib/format';

const ratio = (o) => (o.target ? Math.round((o.done / o.target) * 100) : o.done ? 100 : 0);

export default function Marketing() {
  const { isStaff } = useAuth();
  const [month, setMonth] = useState(monthKey());
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const { data, loading, error, reload } = useApi('/dashboard/marketing', { params: { month }, topics: ['marketing', 'tasks', 'attendance', 'daily-reports', 'users'] });
  const [openTask, setOpenTask] = useState(null);
  const [assigning, setAssigning] = useState(false);

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const t = data.totals;
  const monthLabel = keyToDate(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marketing team"
        subtitle="Client content calendars, deliverables, approvals, SEO and campaigns"
        actions={
          <>
            <div className="flex items-center gap-1 h-11 rounded-md bg-surface px-1 shadow-soft">
              <IconButton icon={ChevronLeft} label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} />
              <span className="w-36 text-center font-display text-[13.5px] font-bold tracking-[-0.02em]">{monthLabel}</span>
              <IconButton icon={ChevronRight} label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} />
            </div>
            {isStaff && <Button variant="secondary" icon={Plus} onClick={() => setCreating(true)}>Add client</Button>}
            <Button icon={Plus} onClick={() => setAssigning(true)}>{isStaff ? 'Assign marketing task' : 'Add my task'}</Button>
          </>
        }
      />

      <StatGrid className="grid-cols-2 md:grid-cols-4 2xl:grid-cols-8">
        <StatCard label="Active clients" value={t.clients} icon={Users} tone="navy" />
        <StatCard label="Posts" value={`${t.posts.done}/${t.posts.target}`} icon={Image} tone="blue" hint="published / target" />
        <StatCard label="Reels" value={`${t.reels.done}/${t.reels.target}`} icon={Clapperboard} tone="violet" />
        <StatCard label="Stories" value={`${t.stories.done}/${t.stories.target}`} icon={Sparkles} tone="orange" />
        <StatCard label="Pending creatives" value={t.pendingCreatives} icon={Hourglass} tone="amber" />
        <StatCard label="Awaiting approval" value={t.approvalsPending} icon={BadgeCheck} tone="red" />
        <StatCard label="SEO tasks" value={`${t.seo.done}/${t.seo.total}`} icon={Search} tone="green" />
        <StatCard label="Live campaigns" value={t.campaignsRunning} icon={Megaphone} tone="slate" />
      </StatGrid>

      {data.members.length > 0 && (
        <Card>
          <CardHeader icon={Users} title="Marketing team right now" subtitle="Current work, load and today's report" />
          <TeamNow members={data.members} onTask={setOpenTask} />
        </Card>
      )}

      <Card>
        <CardHeader icon={CalendarRange} title={`Client deliverables, ${monthLabel}`} subtitle="Completed vs pending work for every client" />
        {data.clients.length === 0 ? (
          <EmptyState icon={Sparkles} title="No marketing clients yet" action={isStaff && <Button icon={Plus} onClick={() => setCreating(true)}>Add client</Button>} />
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <Table>
              <thead><tr><th>Client</th><th>Executive</th><th>Posts</th><th>Reels</th><th>Stories</th><th className="text-right">Pending creatives</th><th className="text-right">Captions</th><th className="text-right">SEO</th><th className="text-right">Campaigns</th><th>Client approval</th></tr></thead>
              <tbody>
                {data.clients.map((c) => (
                  <tr key={c._id} className="cursor-pointer" onClick={() => setOpenId(c._id)}>
                    <td>
                      <div className="font-bold">{c.clientName}</div>
                      <div className="text-[12px] text-muted">{(c.socialAccounts || []).map((s) => s.platform).join(' · ') || 'No accounts'}</div>
                    </td>
                    <td>{c.executive ? <span className="flex items-center gap-2 whitespace-nowrap"><Avatar user={c.executive} size={22} />{c.executive.name}</span> : <span className="text-muted">—</span>}</td>
                    {['posts', 'reels', 'stories'].map((k) => (
                      <td key={k} className="min-w-[110px]">
                        <div className="text-[12px] font-bold tabular">{c.stats[k].done}/{c.stats[k].target}</div>
                        <Progress value={ratio(c.stats[k])} tone={ratio(c.stats[k]) >= 100 ? 'green' : 'blue'} className="mt-1" />
                      </td>
                    ))}
                    <td className={cx('text-right tabular', c.stats.pendingCreatives && 'font-bold text-amber-700')}>{c.stats.pendingCreatives}</td>
                    <td className="text-right tabular">{c.stats.captions.done}/{c.stats.captions.total}</td>
                    <td className="text-right tabular">{c.stats.seo.done}/{c.stats.seo.total}</td>
                    <td className="text-right tabular">{c.stats.campaigns.running} live</td>
                    <td><StatusBadge status={c.approvalStatus} />{c.stats.approvalsPending > 0 && <Badge tone="violet" className="ml-1">{c.stats.approvalsPending} waiting</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </Card>

      {data.clients.length > 0 && (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader title="Planned vs published by client" />
            <div className="px-3 pb-4">
              <Bars data={data.clients.map((c) => ({ name: c.clientName, posted: c.stats.posted, pending: c.stats.planned - c.stats.posted }))} x="name" stacked height={260} series={[{ key: 'posted', label: 'Published', color: SERIES[2] }, { key: 'pending', label: 'Still to publish', color: SERIES[3] }]} />
            </div>
          </Card>
          <Card>
            <CardHeader icon={Users} title="Marketing executives" subtitle="Clients and content this month" />
            <div className="divide-y divide-line/70 px-5 pb-3">
              {data.executives.map((e) => (
                <div key={e.executive?._id || 'none'} className="flex items-center gap-3 py-3">
                  <Avatar user={e.executive || { name: '?' }} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{e.executive?.name || 'Unassigned'}</div>
                    <div className="text-[12px] text-muted">{e.clients} client{e.clients === 1 ? '' : 's'} · {e.posted}/{e.planned} published</div>
                    <Progress value={e.planned ? (e.posted / e.planned) * 100 : 0} className="mt-1.5" tone="green" />
                  </div>
                  {e.pending > 0 && <Badge tone="amber">{e.pending} pending</Badge>}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {data.members.length > 0 && (
        <Card>
          <CardHeader icon={ListTodo} title={`Marketing tasks (${data.tasks.length})`} subtitle="Open work, nearest deadline first" />
          {data.tasks.length === 0 ? <EmptyState compact icon={ListTodo} title="No open tasks" /> : (
            <div className="max-h-[440px] divide-y divide-line overflow-y-auto px-5 pb-3 scrollbar-thin">
              {data.tasks.map((x) => {
                const due = dueInfo(x.deadline, x.status);
                return (
                  <button key={x._id} onClick={() => setOpenTask(x._id)} className="flex w-full items-center gap-3 py-3 text-left">
                    <Avatar user={x.assignee} size={34} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{x.title}</span>
                      <span className="block truncate text-[12.5px] text-muted">{x.assignee?.name}, <span className={cx(due.tone === 'danger' && 'font-bold text-red-600')}>{due.label}</span></span>
                    </span>
                    <StatusBadge status={x.status} />
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      )}

      <TaskDrawer taskId={openTask} onClose={() => setOpenTask(null)} onChanged={() => reload(true)} />
      <TaskFormModal marketing open={assigning} onClose={() => setAssigning(false)} defaults={{ type: 'Content' }} onSaved={() => reload(true)} />
      <ClientDrawer id={openId} month={month} onClose={() => setOpenId(null)} />
      <ClientFormModal open={creating} onClose={() => setCreating(false)} onSaved={(c) => setOpenId(c._id)} />
    </div>
  );
}

/* ---------------------------- Client drawer ------------------------------ */
function ClientDrawer({ id, month, onClose }) {
  const { isStaff } = useAuth();
  const confirm = useConfirm();
  const { data: c, setData, loading } = useApi(id ? `/marketing/clients/${id}` : null, { params: { month }, topics: ['marketing'] });
  const [tab, setTab] = useState('content');
  const [editingItem, setEditingItem] = useState(null);
  const [editingClient, setEditingClient] = useState(false);

  useEffect(() => setTab('content'), [id]);
  if (!id) return null;

  const save = async (patch, msg) => {
    try {
      const r = await api.put(`/marketing/clients/${id}`, patch, { params: { month } });
      setData(r.data);
      if (msg) toast.success(msg);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const updateItem = async (item, patch) => {
    try {
      const r = await api.put(`/marketing/clients/${id}/content/${item._id}`, patch, { params: { month } });
      setData(r.data);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const removeItem = async (item) => {
    if (!(await confirm({ title: 'Remove content?', message: `"${item.title}" will be removed from the calendar.`, confirmText: 'Remove' }))) return;
    const r = await api.delete(`/marketing/clients/${id}/content/${item._id}`, { params: { month } });
    setData(r.data);
  };
  const removeClient = async () => {
    if (!(await confirm({ title: 'Delete client?', message: `${c.clientName} and its entire content calendar will be deleted.`, confirmText: 'Delete client' }))) return;
    await api.delete(`/marketing/clients/${id}`);
    toast.success('Client deleted');
    onClose();
  };

  const items = (c?.content || []).filter((i) => i.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Drawer open onClose={onClose} width="max-w-4xl" title={c ? <span className="flex items-center gap-2">{c.clientName}<StatusBadge status={c.approvalStatus} /></span> : 'Client'}
      footer={c && isStaff && <><Button variant="ghost" icon={Trash2} className="mr-auto text-red-600 hover:bg-red-50" onClick={removeClient}>Delete client</Button><Button variant="secondary" onClick={() => setEditingClient(true)}>Edit client</Button></>}>
      {loading && !c ? <PageLoader /> : c && (
        <div className="p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Posts', c.stats.posts], ['Reels', c.stats.reels], ['Stories', c.stats.stories]].map(([k, v]) => (
              <div key={k} className="flex items-end justify-between well p-4">
                <div>
                  <div className="text-[12.5px] font-bold text-muted">{k}</div>
                  <div className="figure mt-2 text-[28px] leading-none">{v.done}<span className="text-[16px] text-muted">/{v.target}</span></div>
                </div>
                <Dial value={ratio(v)} tone={ratio(v) >= 100 ? 'green' : 'brand'} size={58} />
              </div>
            ))}
            <div className="well p-4">
              <div className="text-[12.5px] font-bold text-muted">Client approval</div>
              <Select className="mt-2 h-9" value={c.approvalStatus} onChange={(e) => save({ approvalStatus: e.target.value }, 'Approval status updated')} options={['Pending', 'Approved', 'Changes Requested', 'Not Required']} />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-[12px] text-muted">
            {c.executive && <span className="flex items-center gap-1.5"><Avatar user={c.executive} size={18} />{c.executive.name} (executive)</span>}
            {(c.socialAccounts || []).map((s, i) => <Badge key={i} tone="slate">{s.platform}{s.handle ? `: ${s.handle}` : ''}</Badge>)}
          </div>

          <div className="mt-5"><Tabs value={tab} onChange={setTab} tabs={[{ value: 'content', label: 'Content calendar', count: items.length }, { value: 'seo', label: 'SEO work', count: c.seo.length }, { value: 'campaigns', label: 'Campaigns', count: c.campaigns.length }, { value: 'notes', label: 'Notes' }]} /></div>

          {tab === 'content' && (
            <div className="mt-4">
              <div className="mb-3 flex justify-end"><Button size="sm" icon={Plus} onClick={() => setEditingItem({ date: `${month}-${String(new Date().getDate()).padStart(2, '0')}` })}>Plan content</Button></div>
              {items.length === 0 ? <EmptyState compact title="No content planned for this month" /> : (
                <div className="overflow-x-auto rounded-md border border-line scrollbar-thin">
                  <Table>
                    <thead><tr><th>Date</th><th>Content</th><th>Status</th><th>Approval</th><th>Caption</th><th /></tr></thead>
                    <tbody>
                      {items.map((i) => (
                        <tr key={i._id}>
                          <td className="whitespace-nowrap">{fmtDate(i.date, 'EEE dd')}</td>
                          <td className="max-w-[220px]"><button onClick={() => setEditingItem(i)} className="text-left"><div className="truncate font-bold hover:text-brand-700">{i.title}</div><div className="text-[12px] text-muted">{i.type}{i.platform ? ` · ${i.platform}` : ''}{i.assignee ? ` · ${i.assignee.name}` : ''}</div></button></td>
                          <td><Select className="h-9 w-44" value={i.status} onChange={(e) => updateItem(i, { status: e.target.value })} options={CONTENT_STATUSES} /></td>
                          <td><Select className="h-9 w-40" value={i.approval} onChange={(e) => updateItem(i, { approval: e.target.value })} options={APPROVALS} /></td>
                          <td>{i.caption?.trim() ? <Badge tone="green">Written</Badge> : <Badge tone="gray">Missing</Badge>}</td>
                          <td><IconButton icon={Trash2} label="Remove" onClick={() => removeItem(i)} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              )}
            </div>
          )}

          {tab === 'seo' && <ListEditor items={c.seo} onSave={(seo) => save({ seo }, 'SEO work saved')} fields={[{ key: 'title', label: 'SEO task', type: 'text' }, { key: 'due', label: 'Due', type: 'date' }, { key: 'status', label: 'Status', options: ['Pending', 'In Progress', 'Done'] }]} empty={{ title: '', status: 'Pending', due: '' }} />}
          {tab === 'campaigns' && <ListEditor items={c.campaigns} onSave={(campaigns) => save({ campaigns }, 'Campaigns saved')} fields={[{ key: 'name', label: 'Campaign', type: 'text' }, { key: 'platform', label: 'Platform', type: 'text' }, { key: 'budget', label: 'Budget', type: 'number' }, { key: 'start', label: 'Start', type: 'date' }, { key: 'end', label: 'End', type: 'date' }, { key: 'status', label: 'Status', options: ['Planned', 'Running', 'Paused', 'Completed'] }]} empty={{ name: '', platform: '', status: 'Planned' }} />}
          {tab === 'notes' && <NotesEditor value={c.notes || ''} onSave={(notes) => save({ notes }, 'Notes saved')} />}
        </div>
      )}
      {c && <ContentModal item={editingItem} client={c} month={month} onClose={() => setEditingItem(null)} onSaved={setData} />}
      {c && <ClientFormModal open={editingClient} client={c} onClose={() => setEditingClient(false)} onSaved={() => {}} />}
    </Drawer>
  );
}

function ListEditor({ items, fields, empty, onSave }) {
  const [rows, setRows] = useState(items);
  // Live refreshes hand over a new array each time; only reset when the saved rows really changed.
  const saved = JSON.stringify(items);
  useEffect(() => setRows(JSON.parse(saved)), [saved]);
  const set = (i, k, v) => setRows((r) => r.map((x, idx) => (idx === i ? { ...x, [k]: v } : x)));
  const dirty = JSON.stringify(rows) !== saved;
  return (
    <div className="mt-4 space-y-2">
      {rows.map((r, i) => (
        <div key={r._id || i} className="flex flex-wrap items-center gap-2 well p-2.5">
          {fields.map((f) => f.options ? (
            <Select key={f.key} className="h-9 w-36" value={r[f.key] || ''} onChange={(e) => set(i, f.key, e.target.value)} options={f.options} />
          ) : (
            <Input key={f.key} className={cx('h-9', f.type === 'text' ? 'min-w-40 flex-1' : 'w-36')} type={f.type} placeholder={f.label} value={r[f.key] ?? ''} onChange={(e) => set(i, f.key, e.target.value)} />
          ))}
          <IconButton icon={Trash2} label="Remove" onClick={() => setRows((rr) => rr.filter((_, idx) => idx !== i))} />
        </div>
      ))}
      {rows.length === 0 && <p className="py-4 text-center text-[13px] text-muted">Nothing added yet.</p>}
      <div className="flex justify-between pt-1">
        <Button size="sm" variant="secondary" icon={Plus} onClick={() => setRows((r) => [...r, { ...empty }])}>Add</Button>
        <Button size="sm" disabled={!dirty} onClick={() => onSave(rows.filter((r) => (r.title || r.name || '').trim()))}>Save changes</Button>
      </div>
    </div>
  );
}

function NotesEditor({ value, onSave }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <div className="mt-4 space-y-2">
      <Textarea rows={8} value={v} onChange={(e) => setV(e.target.value)} placeholder="Brand guidelines, client preferences, login hints (never passwords)…" />
      <div className="flex justify-end"><Button size="sm" disabled={v === value} onClick={() => onSave(v)}>Save notes</Button></div>
    </div>
  );
}

function ContentModal({ item, client, month, onClose, onSaved }) {
  const { data: users } = useDirectory();
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (item) setForm({ type: 'Post', platform: client.socialAccounts?.[0]?.platform || 'Instagram', status: 'Planned', approval: 'Not Sent', title: '', caption: '', link: '', ...item, assignee: item.assignee?._id || item.assignee || '' });
  }, [item, client]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { ...form, assignee: form.assignee || undefined };
    try {
      const r = item._id ? await api.put(`/marketing/clients/${client._id}/content/${item._id}`, body, { params: { month } }) : await api.post(`/marketing/clients/${client._id}/content`, body, { params: { month } });
      onSaved(r.data);
      toast.success(item._id ? 'Content updated' : 'Content planned');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!item} onClose={onClose} title={item?._id ? 'Edit content' : 'Plan content'} subtitle={client.clientName} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="content-form" loading={busy}>Save</Button></>}>
      <form id="content-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" required className="sm:col-span-2"><Input value={form.title || ''} onChange={set('title')} required /></Field>
        <Field label="Date" required><Input type="date" value={form.date || ''} onChange={set('date')} required /></Field>
        <Field label="Type"><Select value={form.type} onChange={set('type')} options={CONTENT_TYPES} /></Field>
        <Field label="Platform"><Input value={form.platform || ''} onChange={set('platform')} /></Field>
        <Field label="Designer / owner"><Select value={form.assignee} onChange={set('assignee')} placeholder="Unassigned" options={userOptions(users)} /></Field>
        <Field label="Status"><Select value={form.status} onChange={set('status')} options={CONTENT_STATUSES} /></Field>
        <Field label="Client approval"><Select value={form.approval} onChange={set('approval')} options={APPROVALS} /></Field>
        <Field label="Caption" className="sm:col-span-2"><Textarea rows={4} value={form.caption || ''} onChange={set('caption')} placeholder="Caption, hashtags, CTA…" /></Field>
        <Field label="Creative / post link" className="sm:col-span-2"><Input value={form.link || ''} onChange={set('link')} placeholder="https://" /></Field>
      </form>
    </Modal>
  );
}

function ClientFormModal({ open, client, onClose, onSaved }) {
  const { data: users } = useDirectory();
  const { data: projects } = useProjectList(open);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm(client ? {
      clientName: client.clientName, project: client.project?._id || '', executive: client.executive?._id || '', team: (client.team || []).map((t) => t._id || t),
      monthlyTargets: { ...client.monthlyTargets }, socialAccounts: client.socialAccounts?.length ? client.socialAccounts : [{ platform: 'Instagram', handle: '' }], approvalStatus: client.approvalStatus,
    } : { clientName: '', project: '', executive: '', team: [], monthlyTargets: { posts: 12, reels: 4, stories: 15 }, socialAccounts: [{ platform: 'Instagram', handle: '' }], approvalStatus: 'Pending' });
  }, [open, client]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setTarget = (k) => (e) => setForm((f) => ({ ...f, monthlyTargets: { ...f.monthlyTargets, [k]: Number(e.target.value) || 0 } }));
  const setAcc = (i, k, v) => setForm((f) => ({ ...f, socialAccounts: f.socialAccounts.map((a, idx) => (idx === i ? { ...a, [k]: v } : a)) }));
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { ...form, project: form.project || '', executive: form.executive || '', socialAccounts: form.socialAccounts.filter((a) => a.platform?.trim()) };
    try {
      const r = client ? await api.put(`/marketing/clients/${client._id}`, body) : await api.post('/marketing/clients', body);
      toast.success(client ? 'Client updated' : 'Client added');
      onSaved(r.data);
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  const people = userOptions(users);
  return (
    <Modal open={open} onClose={onClose} title={client ? 'Edit client' : 'Add marketing client'} size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="client-form" loading={busy}>Save</Button></>}>
      <form id="client-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Client name" required><Input value={form.clientName || ''} onChange={set('clientName')} required /></Field>
        <Field label="Linked project"><Select value={form.project || ''} onChange={set('project')} placeholder="None" options={projects.map((p) => ({ value: p._id, label: p.name }))} /></Field>
        <Field label="Marketing executive"><Select value={form.executive || ''} onChange={set('executive')} placeholder="Select" options={people} /></Field>
        <Field label="Client approval status"><Select value={form.approvalStatus || 'Pending'} onChange={set('approvalStatus')} options={['Pending', 'Approved', 'Changes Requested', 'Not Required']} /></Field>
        <div className="sm:col-span-2">
          <span className="label">Monthly targets</span>
          <div className="grid grid-cols-3 gap-3">
            {['posts', 'reels', 'stories'].map((k) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)}><Input type="number" min="0" value={form.monthlyTargets?.[k] ?? 0} onChange={setTarget(k)} /></Field>)}
          </div>
        </div>
        <div className="sm:col-span-2">
          <span className="label">Social media accounts</span>
          <div className="space-y-2">
            {(form.socialAccounts || []).map((a, i) => (
              <div key={i} className="flex gap-2">
                <Select className="w-40" value={a.platform} onChange={(e) => setAcc(i, 'platform', e.target.value)} options={['Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'X / Twitter', 'Pinterest', 'Google Business', 'Website']} />
                <Input value={a.handle || ''} onChange={(e) => setAcc(i, 'handle', e.target.value)} placeholder="@handle or page name" />
                <IconButton icon={Trash2} label="Remove account" onClick={() => setForm((f) => ({ ...f, socialAccounts: f.socialAccounts.filter((_, idx) => idx !== i) }))} />
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setForm((f) => ({ ...f, socialAccounts: [...(f.socialAccounts || []), { platform: 'Instagram', handle: '' }] }))} className="mt-2 link inline-flex items-center gap-1"><Plus className="size-3.5" /> Add account</button>
        </div>
        <div className="sm:col-span-2">
          <span className="label">Team</span>
          <div className="flex flex-wrap gap-2">
            {people.map((u) => <button type="button" key={u.value} onClick={() => setForm((f) => ({ ...f, team: f.team.includes(u.value) ? f.team.filter((x) => x !== u.value) : [...f.team, u.value] }))} className="chip" data-on={!!form.team?.includes(u.value)}>{u.label.split(' · ')[0]}</button>)}
          </div>
        </div>
      </form>
    </Modal>
  );
}
