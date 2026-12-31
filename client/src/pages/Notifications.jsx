import { useNavigate } from 'react-router-dom';
import { isToday, isYesterday } from 'date-fns';
import { NotifIcon } from '../components/Layout';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useRealtime } from '../context/RealtimeContext';
import { useApi } from '../hooks/useApi';
import { Button, Card, EmptyState, IconButton, PageHeader, PageLoader, cx } from '../components/ui';
import { ago, fmtDate, fmtDateTime, readable } from '../lib/format';
import { useEffect } from 'react';

/** Newest first, split under Today / Yesterday / date headings. */
function byDay(items) {
  const groups = new Map();
  for (const n of items) {
    const d = new Date(n.createdAt);
    const key = isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : fmtDate(d, 'EEEE, dd MMMM');
    groups.set(key, [...(groups.get(key) || []), n]);
  }
  return [...groups];
}

export default function Notifications() {
  const navigate = useNavigate();
  const { setUnread, notifVersion } = useRealtime();
  const { data, setData, loading, reload } = useApi('/notifications', { params: { limit: 200 } });
  useEffect(() => { if (notifVersion) reload(true); }, [notifVersion, reload]);

  const readAll = async () => {
    await api.put('/notifications/read-all');
    setUnread(0);
    setData((d) => ({ ...d, unread: 0, items: d.items.map((i) => ({ ...i, read: true })) }));
  };
  const open = async (n) => {
    if (!n.read) {
      await api.put(`/notifications/${n._id}/read`);
      setUnread((u) => Math.max(0, u - 1));
    }
    if (n.link) navigate(n.link);
    else setData((d) => ({ ...d, items: d.items.map((i) => (i._id === n._id ? { ...i, read: true } : i)) }));
  };
  const remove = async (n) => {
    await api.delete(`/notifications/${n._id}`);
    if (!n.read) setUnread((u) => Math.max(0, u - 1));
    setData((d) => ({ ...d, items: d.items.filter((i) => i._id !== n._id) }));
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Notifications" subtitle={data ? `${data.unread} unread` : ''} actions={<Button variant="secondary" icon={CheckCheck} onClick={readAll}>Mark all read</Button>} />
      {loading && !data ? <PageLoader /> : !data?.items.length ? <Card><EmptyState icon={Bell} title="No notifications" message="Task assignments, deadlines, approvals and announcements will appear here." /></Card> : (
        <div className="space-y-8">
          {byDay(data.items).map(([day, items]) => (
            <section key={day}>
              <h2 className="mb-3 text-[17px] font-bold tracking-[-0.025em]">{day}</h2>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">
                  {items.map((n) => (
                    <li key={n._id} className={cx('group flex items-start gap-3.5 px-5 py-4 transition-colors hover:bg-brand-50', !n.read && 'bg-brand-50/60')}>
                      <NotifIcon type={n.type} read={n.read} />
                      <button onClick={() => open(n)} className="min-w-0 flex-1 text-left">
                        <span className="flex items-center gap-2 text-[14px] font-bold text-ink">{n.title}{!n.read && <span className="diamond size-[7px] bg-brand-500" title="Unread" />}</span>
                        {n.message && <span className="mt-0.5 block text-[13.5px] text-gray-600">{readable(n.message)}</span>}
                        <span className="mt-1 block text-[12.5px] text-muted" title={fmtDateTime(n.createdAt)}>{ago(n.createdAt)}</span>
                      </button>
                      <IconButton icon={Trash2} label="Delete" className="hover:text-red-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100" onClick={() => remove(n)} />
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
