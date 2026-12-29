import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addDays, addMonths, addWeeks, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight, Clock, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { useDepartments, useDirectory, userOptions } from '../hooks/useLookups';
import { Badge, Button, Card, Field, IconButton, Input, Modal, PageHeader, Segmented, Select, Spinner, Textarea, cx, useConfirm } from '../components/ui';
import { CAL_COLORS, EVENT_TYPES, STATUS_LABEL } from '../lib/constants';
import { dateKey, fmtDate, fmtTime } from '../lib/format';

const LAYERS = [
  { key: 'event', label: 'Events & meetings' },
  { key: 'task-deadline', label: 'Task deadlines' },
  { key: 'project-deadline', label: 'Project deadlines' },
  { key: 'leave', label: 'Leaves' },
  { key: 'attendance', label: 'Attendance' },
];

const styleOf = (item) => {
  if (item.kind === 'attendance') {
    const s = item.data?.status;
    return s === 'absent' ? { bg: 'bg-red-50', text: 'text-red-700', dot: 'bg-red-500' } : s === 'late' || s === 'half-day' ? { bg: 'bg-amber-50', text: 'text-amber-800', dot: 'bg-amber-500' } : s === 'weekly-off' ? { bg: 'bg-gray-50', text: 'text-gray-500', dot: 'bg-gray-400' } : CAL_COLORS.attendance;
  }
  return CAL_COLORS[item.kind === 'event' ? item.type : item.kind] || CAL_COLORS.other;
};
const titleOf = (item) => (item.kind === 'attendance' && item.data?.status ? (STATUS_LABEL[item.data.status] || item.title) : item.title);

export default function CalendarPage() {
  const { isStaff } = useAuth();
  const navigate = useNavigate();
  const [view, setView] = useState('month');
  const [cursor, setCursor] = useState(new Date());
  const [layers, setLayers] = useState(() => new Set(LAYERS.map((l) => l.key)));
  const [forUser, setForUser] = useState('');
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);
  const { data: users } = useDirectory();

  const range = useMemo(() => {
    if (view === 'month') return [startOfWeek(startOfMonth(cursor)), endOfWeek(endOfMonth(cursor))];
    if (view === 'week') return [startOfWeek(cursor), endOfWeek(cursor)];
    return [cursor, cursor];
  }, [view, cursor]);
  const { data, loading } = useApi('/calendar', { params: { start: dateKey(range[0]), end: dateKey(range[1]), user: forUser || undefined }, topics: ['calendar', 'tasks', 'projects', 'leaves', 'attendance'], initial: [] });
  const items = data.filter((i) => layers.has(i.kind));

  const itemsOn = (day) => items.filter((i) => {
    const s = new Date(i.start);
    const e = new Date(i.end);
    const d0 = new Date(day); d0.setHours(0, 0, 0, 0);
    const d1 = new Date(day); d1.setHours(23, 59, 59, 999);
    return s <= d1 && e >= d0;
  }).sort((a, b) => (a.allDay === b.allDay ? new Date(a.start) - new Date(b.start) : a.allDay ? -1 : 1));

  const move = (n) => setCursor((c) => (view === 'month' ? addMonths(c, n) : view === 'week' ? addWeeks(c, n) : addDays(c, n)));
  const title = view === 'month' ? format(cursor, 'MMMM yyyy') : view === 'week' ? `${format(range[0], 'dd MMM')} – ${format(range[1], 'dd MMM yyyy')}` : format(cursor, 'EEEE, dd MMMM yyyy');

  const openItem = (item) => {
    if (item.kind === 'task-deadline') return navigate(`/tasks?open=${item.data._id}`);
    if (item.kind === 'project-deadline') return navigate(`/projects/${item.data._id}`);
    setSelected(item);
  };

  return (
    <div>
      <PageHeader
        title="Company calendar"
        subtitle="Meetings, holidays, leaves, deadlines and attendance in one view"
        actions={isStaff && <Button icon={Plus} onClick={() => setEditing({ start: dateKey(cursor) })}>New event</Button>}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_240px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
            <div className="flex items-center gap-1">
              <IconButton icon={ChevronLeft} label="Previous" onClick={() => move(-1)} />
              <IconButton icon={ChevronRight} label="Next" onClick={() => move(1)} />
              <Button size="sm" variant="secondary" onClick={() => setCursor(new Date())}>Today</Button>
            </div>
            <h2 className="text-[16px] font-semibold">{title}</h2>
            {loading && <Spinner className="size-4" />}
            <div className="ml-auto"><Segmented size="sm" value={view} onChange={setView} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} /></div>
          </div>

          {view === 'month' && (
            <div className="grid grid-cols-7">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="border-b border-line bg-gray-50/70 py-2 text-center text-[11.5px] font-semibold text-muted">{d}</div>)}
              {Array.from({ length: Math.round((range[1] - range[0]) / 864e5) + 1 }).map((_, i) => {
                const day = addDays(range[0], i);
                const list = itemsOn(day);
                const today = isSameDay(day, new Date());
                return (
                  <div key={i} onDoubleClick={() => isStaff && setEditing({ start: dateKey(day) })} className={cx('min-h-[112px] border-r border-b border-line p-1.5 last:border-r-0 [&:nth-child(7n)]:border-r-0', !isSameMonth(day, cursor) && 'bg-gray-50/60')}>
                    <button onClick={() => { setCursor(day); setView('day'); }} className={cx('mb-1 flex size-6 items-center justify-center rounded-full text-[12px] font-semibold', today ? 'bg-navy-900 text-white' : isSameMonth(day, cursor) ? 'text-ink hover:bg-gray-100' : 'text-gray-400')}>
                      {format(day, 'd')}
                    </button>
                    <div className="space-y-0.5">
                      {list.slice(0, 3).map((it) => {
                        const st = styleOf(it);
                        return (
                          <button key={it.id} onClick={() => openItem(it)} title={titleOf(it)} className={cx('flex w-full items-center gap-1 truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium', st.bg, st.text)}>
                            <span className={cx('size-1.5 shrink-0 rounded-full', st.dot)} />
                            <span className="truncate">{!it.allDay && `${format(new Date(it.start), 'HH:mm')} `}{titleOf(it)}</span>
                          </button>
                        );
                      })}
                      {list.length > 3 && <button onClick={() => { setCursor(day); setView('day'); }} className="px-1.5 text-[11px] font-medium text-muted hover:text-ink">+{list.length - 3} more</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {view === 'week' && (
            <div className="grid grid-cols-1 divide-y divide-line sm:grid-cols-7 sm:divide-x sm:divide-y-0">
              {Array.from({ length: 7 }).map((_, i) => {
                const day = addDays(range[0], i);
                const list = itemsOn(day);
                return (
                  <div key={i} className="min-h-[420px] p-2">
                    <button onClick={() => { setCursor(day); setView('day'); }} className={cx('mb-2 w-full rounded-lg py-1.5 text-center', isSameDay(day, new Date()) ? 'bg-navy-900 text-white' : 'hover:bg-gray-50')}>
                      <div className="text-[11px] font-medium uppercase opacity-80">{format(day, 'EEE')}</div>
                      <div className="text-[18px] font-semibold">{format(day, 'd')}</div>
                    </button>
                    <div className="space-y-1">
                      {list.map((it) => <CalItem key={it.id} item={it} onClick={() => openItem(it)} />)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {view === 'day' && (
            <div className="p-4">
              {itemsOn(cursor).length === 0 ? <p className="py-16 text-center text-[13px] text-muted">Nothing scheduled.</p> : (
                <div className="space-y-2">{itemsOn(cursor).map((it) => <CalItem key={it.id} item={it} onClick={() => openItem(it)} detailed />)}</div>
              )}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-4">
            <h3 className="mb-3 text-[13px] font-semibold">Show</h3>
            <div className="space-y-2">
              {LAYERS.map((l) => {
                const st = l.key === 'event' ? CAL_COLORS.meeting : CAL_COLORS[l.key];
                return (
                  <label key={l.key} className="flex cursor-pointer items-center gap-2.5 text-[13px]">
                    <input type="checkbox" className="size-4 accent-navy-800" checked={layers.has(l.key)} onChange={() => setLayers((s) => { const n = new Set(s); n.has(l.key) ? n.delete(l.key) : n.add(l.key); return n; })} />
                    <span className={cx('size-2.5 rounded-full', st.dot)} />
                    {l.label}
                  </label>
                );
              })}
            </div>
          </Card>
          {isStaff && (
            <Card className="p-4">
              <h3 className="mb-2 text-[13px] font-semibold">Attendance of</h3>
              <Select value={forUser} onChange={(e) => setForUser(e.target.value)} placeholder="Team summary" options={userOptions(users)} />
              <p className="mt-2 text-[11.5px] text-muted">Pick an employee to see their daily attendance on the calendar.</p>
            </Card>
          )}
          <Card className="p-4">
            <h3 className="mb-3 text-[13px] font-semibold">Legend</h3>
            <div className="grid gap-1.5">
              {['meeting', 'client-meeting', 'holiday', 'event', 'task-deadline', 'project-deadline', 'leave'].map((k) => (
                <span key={k} className="flex items-center gap-2 text-[12px] text-gray-600"><span className={cx('size-2.5 rounded-full', CAL_COLORS[k].dot)} />{CAL_COLORS[k].label}</span>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <EventDetail item={selected} onClose={() => setSelected(null)} onEdit={(ev) => { setSelected(null); setEditing(ev); }} />
      <EventModal event={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function CalItem({ item, onClick, detailed }) {
  const st = styleOf(item);
  return (
    <button onClick={onClick} className={cx('w-full rounded-lg px-2.5 py-1.5 text-left', st.bg, st.text)}>
      <div className="flex items-center gap-1.5 text-[12px] font-semibold"><span className={cx('size-1.5 shrink-0 rounded-full', st.dot)} /><span className="truncate">{titleOf(item)}</span></div>
      <div className="mt-0.5 text-[11px] opacity-80">{item.allDay ? 'All day' : `${fmtTime(item.start)} – ${fmtTime(item.end)}`}{detailed && item.data?.location ? ` · ${item.data.location}` : ''}</div>
      {detailed && item.data?.description && <p className="mt-1 text-[12px] opacity-90">{item.data.description}</p>}
    </button>
  );
}

function EventDetail({ item, onClose, onEdit }) {
  const { isAdmin, user } = useAuth();
  const confirm = useConfirm();
  if (!item) return null;
  const ev = item.kind === 'event' ? item.data : null;
  const canEdit = ev && (isAdmin || ev.createdBy?._id === user._id);
  const remove = async () => {
    if (!(await confirm({ title: 'Delete event?', message: `"${ev.title}" will be removed from the calendar.`, confirmText: 'Delete' }))) return;
    try {
      await api.delete(`/calendar/events/${ev._id}`);
      toast.success('Event deleted');
      onClose();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <Modal open onClose={onClose} size="sm" title={titleOf(item)} subtitle={item.kind === 'event' ? CAL_COLORS[item.type]?.label : CAL_COLORS[item.kind]?.label}
      footer={canEdit ? <><Button variant="ghost" icon={Trash2} className="mr-auto text-red-600 hover:bg-red-50" onClick={remove}>Delete</Button><Button variant="secondary" icon={Pencil} onClick={() => onEdit(ev)}>Edit</Button></> : <Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="space-y-3 text-[13.5px]">
        <p className="flex items-center gap-2 text-gray-700"><Clock className="size-4 text-gray-400" />{item.allDay ? `${fmtDate(item.start)}${dateKey(new Date(item.start)) !== dateKey(new Date(item.end)) ? ` – ${fmtDate(item.end)}` : ''} · all day` : `${fmtDate(item.start)} · ${fmtTime(item.start)} – ${fmtTime(item.end)}`}</p>
        {ev?.location && <p className="flex items-center gap-2 text-gray-700"><MapPin className="size-4 text-gray-400" />{ev.location}</p>}
        {ev?.description && <p className="whitespace-pre-wrap text-gray-700">{ev.description}</p>}
        {ev && <p className="text-[12px] text-muted">For: {ev.audience === 'all' ? 'Everyone' : ev.audience === 'department' ? 'Selected departments' : (ev.attendees || []).map((a) => a.name).join(', ')} · created by {ev.createdBy?.name}</p>}
        {item.kind === 'leave' && <p className="text-gray-700">{item.data.user?.name} is on leave {fmtDate(item.data.from)} → {fmtDate(item.data.to)}{item.data.type ? ` (${item.data.type})` : ''}.</p>}
        {item.kind === 'attendance' && item.data?.record && (
          <div className="flex gap-2"><Badge tone="slate">In {fmtTime(item.data.record.checkIn)}</Badge><Badge tone="slate">Out {fmtTime(item.data.record.checkOut)}</Badge></div>
        )}
      </div>
    </Modal>
  );
}

const toLocalInput = (d) => (d ? `${dateKey(new Date(d))}T${new Date(d).toTimeString().slice(0, 5)}` : '');

function EventModal({ event, onClose }) {
  const { isAdmin } = useAuth();
  const { data: depts } = useDepartments();
  const { data: users } = useDirectory();
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!event) return;
    if (event._id) {
      setForm({ ...event, start: event.allDay ? dateKey(new Date(event.start)) : toLocalInput(event.start), end: event.allDay ? dateKey(new Date(event.end)) : toLocalInput(event.end), departments: (event.departments || []).map((d) => d._id || d), attendees: (event.attendees || []).map((a) => a._id || a) });
    } else {
      const day = event.start || dateKey();
      setForm({ title: '', description: '', type: 'meeting', allDay: false, start: `${day}T11:00`, end: `${day}T12:00`, location: '', audience: isAdmin ? 'all' : 'department', departments: [], attendees: [] });
    }
  }, [event, isAdmin]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setAllDay = (e) => {
    const allDay = e.target.checked;
    setForm((f) => ({ ...f, allDay, start: allDay ? f.start.slice(0, 10) : `${f.start.slice(0, 10)}T11:00`, end: allDay ? f.end.slice(0, 10) : `${f.end.slice(0, 10)}T12:00` }));
  };
  const toggle = (k, id) => setForm((f) => ({ ...f, [k]: f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id] }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const payload = {
      title: form.title, description: form.description, type: form.type, allDay: form.allDay, location: form.location, audience: form.audience, departments: form.departments, attendees: form.attendees,
      start: form.allDay ? `${form.start}T00:00:00` : form.start, end: form.allDay ? `${form.end || form.start}T23:59:00` : form.end,
    };
    payload.start = new Date(payload.start).toISOString();
    payload.end = new Date(payload.end).toISOString();
    try {
      if (event._id) await api.put(`/calendar/events/${event._id}`, payload);
      else await api.post('/calendar/events', payload);
      toast.success(event._id ? 'Event updated' : 'Event created');
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!event} onClose={onClose} title={event?._id ? 'Edit event' : 'New calendar event'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="event-form" loading={busy}>Save</Button></>}>
      <form id="event-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" required className="sm:col-span-2"><Input value={form.title || ''} onChange={set('title')} required /></Field>
        <Field label="Type"><Select value={form.type || 'meeting'} onChange={set('type')} options={EVENT_TYPES.filter((t) => isAdmin || t.value !== 'holiday')} /></Field>
        <Field label="Location / link"><Input value={form.location || ''} onChange={set('location')} placeholder="Conference room / Meet link" /></Field>
        <label className="flex items-center gap-2 text-[13px] sm:col-span-2"><input type="checkbox" className="size-4 accent-navy-800" checked={!!form.allDay} onChange={setAllDay} /> All-day event</label>
        <Field label="Starts" required><Input type={form.allDay ? 'date' : 'datetime-local'} value={form.start || ''} onChange={set('start')} required /></Field>
        <Field label="Ends" required><Input type={form.allDay ? 'date' : 'datetime-local'} value={form.end || ''} min={form.start} onChange={set('end')} required /></Field>
        <Field label="Who is it for?" className="sm:col-span-2">
          <Select value={form.audience || 'all'} onChange={set('audience')} options={[...(isAdmin ? [{ value: 'all', label: 'Everyone' }] : []), { value: 'department', label: 'Departments' }, { value: 'users', label: 'Specific people' }]} />
        </Field>
        {form.audience === 'department' && isAdmin && (
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            {depts.map((d) => <button type="button" key={d._id} onClick={() => toggle('departments', d._id)} className={cx('rounded-full border px-3 py-1 text-[12.5px]', form.departments?.includes(d._id) ? 'border-navy-700 bg-navy-900 text-white' : 'border-line')}>{d.name}</button>)}
          </div>
        )}
        {form.audience === 'users' && (
          <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto sm:col-span-2">
            {userOptions(users).map((u) => <button type="button" key={u.value} onClick={() => toggle('attendees', u.value)} className={cx('rounded-full border px-3 py-1 text-[12.5px]', form.attendees?.includes(u.value) ? 'border-[#257de0] bg-blue-50 text-blue-800' : 'border-line')}>{u.label.split(' · ')[0]}</button>)}
          </div>
        )}
        <Field label="Description" className="sm:col-span-2"><Textarea rows={3} value={form.description || ''} onChange={set('description')} /></Field>
      </form>
    </Modal>
  );
}
