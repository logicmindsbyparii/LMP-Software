import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ATT_DAY_STYLE, STATUS_LABEL } from '../lib/constants';
import { dateKey, fmtMinutes, fmtTime, keyToDate } from '../lib/format';
import { cx, IconButton } from './ui';

export const LEGEND = ['present', 'late', 'half-day', 'absent', 'leave', 'holiday', 'weekly-off'];

export function shiftMonth(month, n) {
  const d = keyToDate(`${month}-01`);
  d.setMonth(d.getMonth() + n);
  return dateKey(d).slice(0, 7);
}

/** Month grid of attendance statuses (from GET /attendance/calendar). */
export default function AttendanceCalendar({ month, onMonth, days = [], onDayClick }) {
  const first = keyToDate(`${month}-01`);
  const lead = first.getDay();
  const today = dateKey();
  const label = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[19px] font-bold tracking-[-0.03em]">{label}</h3>
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))} />
          <button onClick={() => onMonth(today.slice(0, 7))} className="rounded-md px-2.5 py-1.5 text-[12.5px] font-bold text-gray-600 hover:bg-brand-50 hover:text-brand-700">
            Today
          </button>
          <IconButton icon={ChevronRight} label="Next month" onClick={() => onMonth(shiftMonth(month, 1))} />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[12px] font-bold text-muted">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="pb-1">{d}</div>
        ))}
        {Array.from({ length: lead }).map((_, i) => <div key={`l${i}`} />)}
        {days.map((d) => {
          const r = d.record;
          const title = [STATUS_LABEL[d.status] || 'No record', r?.checkIn && `In ${fmtTime(r.checkIn)}`, r?.checkOut && `Out ${fmtTime(r.checkOut)}`, r?.workedMinutes && `Worked ${fmtMinutes(r.workedMinutes)}`].filter(Boolean).join(' · ');
          return (
            <button
              key={d.date}
              type="button"
              title={title}
              onClick={() => onDayClick?.(d)}
              className={cx(
                'flex h-14 flex-col items-start justify-between rounded-md p-2 text-[13px] leading-none font-bold transition-transform duration-200 hover:-translate-y-0.5 max-sm:h-12 max-sm:p-1.5',
                d.status ? ATT_DAY_STYLE[d.status] : 'text-gray-400 shadow-[inset_2px_2px_5px_var(--nm-dark),inset_-2px_-2px_5px_var(--nm-light)]',
                d.date === today && 'ring-2 ring-brand-900 ring-offset-2 ring-offset-surface'
              )}
            >
              {Number(d.date.slice(8))}
              {r?.checkIn && <span className="text-[10.5px] font-semibold tabular max-sm:text-[9px]">{d.date === today && !r.checkOut ? 'Now' : fmtMinutes(r.workedMinutes || 0).replace(' ', '')}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {LEGEND.map((s) => (
          <span key={s} className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-700">
            <span className={cx('size-3 rounded-[3px]', ATT_DAY_STYLE[s])} />
            {STATUS_LABEL[s]}
          </span>
        ))}
      </div>
    </div>
  );
}
