import { useState } from 'react';
import { History } from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { useDirectory } from '../hooks/useLookups';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, PageLoader, Table, Select } from '../components/ui';
import { fmtDateTime, readable } from '../lib/format';

const ENTITIES = ['attendance', 'task', 'project', 'daily-report', 'leave', 'user', 'department', 'event', 'announcement', 'marketing-client', 'marketing-content', 'report', 'auth'];
const ACTION_TONE = { create: 'green', update: 'blue', delete: 'red', correct: 'amber', review: 'violet', 'check-in': 'green', 'check-out': 'slate', login: 'gray', export: 'sky' };

export default function ActivityLog() {
  const [entity, setEntity] = useState('');
  const [user, setUser] = useState('');
  const [page, setPage] = useState(1);
  const { data: users } = useDirectory();
  const { data, loading, error, reload } = useApi('/activity', { params: { entity: entity || undefined, user: user || undefined, page, limit: 50 }, topics: ['activity'] });

  return (
    <div>
      <PageHeader title="Activity log" subtitle="Every important change, with who made it and when" />
      <Card className="mb-4 flex flex-wrap gap-2 p-3">
        <Select value={entity} onChange={(e) => { setEntity(e.target.value); setPage(1); }} className="w-48" placeholder="All areas" options={ENTITIES.map((e) => ({ value: e, label: e[0].toUpperCase() + e.slice(1).replace(/-/g, ' ') }))} />
        <Select value={user} onChange={(e) => { setUser(e.target.value); setPage(1); }} className="w-48" placeholder="Everyone" options={users.map((u) => ({ value: u._id, label: u.name }))} />
      </Card>
      <Card className="overflow-hidden">
        {loading && !data ? <PageLoader /> : error ? <ErrorState message={error} onRetry={reload} /> : data.items.length === 0 ? <EmptyState icon={History} title="No activity recorded" /> : (
          <>
            <div className="overflow-x-auto scrollbar-thin">
              <Table>
                <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Area</th><th>Details</th><th>IP</th></tr></thead>
                <tbody>
                  {data.items.map((a) => (
                    <tr key={a._id}>
                      <td className="whitespace-nowrap text-muted tabular">{fmtDateTime(a.createdAt)}</td>
                      <td><span className="flex items-center gap-2 whitespace-nowrap"><Avatar user={a.user} size={22} />{a.user?.name || 'System'}</span></td>
                      <td><Badge tone={ACTION_TONE[a.action] || 'gray'}>{a.action[0].toUpperCase() + a.action.slice(1).replace(/-/g, ' ')}</Badge></td>
                      <td className="text-muted">{a.entity[0].toUpperCase() + a.entity.slice(1).replace(/-/g, " ")}</td>
                      <td className="max-w-[460px] text-[13px]">{readable(a.description)}</td>
                      <td className="tabular text-[12.5px] text-muted">{a.ip}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[12.5px] text-muted">
              <span>{data.total} entries, page {data.page} of {data.pages || 1}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="secondary" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
