import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import { useRealtime } from '../context/RealtimeContext';
import { useApi } from '../hooks/useApi';
import { Button, Card, EmptyState, IconButton, PageHeader, PageLoader, cx } from '../components/ui';
import { ago, fmtDateTime } from '../lib/format';
import { useEffect } from 'react';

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
      <Card className="overflow-hidden">
        {loading && !data ? <PageLoader /> : !data?.items.length ? <EmptyState icon={Bell} title="No notifications" message="Task assignments, deadlines, approvals and announcements will appear here." /> : (
          <ul className="divide-y divide-line">
            {data.items.map((n) => (
              <li key={n._id} className={cx('group flex items-start gap-3 px-5 py-3.5', !n.read && 'bg-navy-50/40')}>
                <span className={cx('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-[#257de0]')} />
                <button onClick={() => open(n)} className="min-w-0 flex-1 text-left">
                  <div className="text-[13.5px] font-medium text-ink">{n.title}</div>
                  {n.message && <p className="mt-0.5 text-[13px] text-gray-600">{n.message}</p>}
                  <p className="mt-1 text-[11.5px] text-muted" title={fmtDateTime(n.createdAt)}>{ago(n.createdAt)}</p>
                </button>
                <IconButton icon={Trash2} label="Delete" className="opacity-0 group-hover:opacity-100" onClick={() => remove(n)} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
