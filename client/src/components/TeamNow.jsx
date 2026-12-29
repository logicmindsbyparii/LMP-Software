import { FileText } from 'lucide-react';
import { Avatar, Badge, StatusBadge } from './ui';

/** Live cards for one team: who is in, what they are on, and whether today's report is in. */
export default function TeamNow({ members, onTask }) {
  return (
    <div className="grid gap-5 px-5 pb-6 sm:grid-cols-2 2xl:grid-cols-4">
      {members.map((d) => (
        <div key={d.user._id} className="well p-4">
          <div className="flex items-center gap-3">
            <Avatar user={d.user} size={44} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-[15.5px] font-bold tracking-[-0.025em]">{d.user.name}</div>
              <div className="truncate text-[12.5px] text-muted">{d.user.designation}</div>
            </div>
            <StatusBadge status={d.state} />
          </div>
          <div className="mt-3 min-h-[44px]">
            {d.current.length ? d.current.slice(0, 2).map((t) => (
              <button key={t._id} onClick={() => onTask(t._id)} className="block w-full truncate py-0.5 text-left text-[13px] hover:text-brand-700">
                <span className="diamond mr-2 size-[6px] bg-brand-500 align-middle" />{t.title}{t.project && <span className="text-muted">, {t.project}</span>}
              </button>
            )) : <p className="text-[13px] text-muted">No task in progress</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone="blue">{d.openTasks} open</Badge>
            {d.overdue > 0 && <Badge tone="red">{d.overdue} overdue</Badge>}
            <Badge tone={d.reportSubmitted ? 'green' : 'gray'}><FileText className="size-3" />{d.reportSubmitted ? 'Report in' : 'No report'}</Badge>
          </div>
        </div>
      ))}
    </div>
  );
}
