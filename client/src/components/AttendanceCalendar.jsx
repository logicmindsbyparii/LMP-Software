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
        <h3 className="text-[15px] font-semibold">{label}</h3>
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Previous month" onClick={() => onMonth(shiftMonth(month, -1))} />
          <button onClick={() => onMonth(today.slice(0, 7))} className="rounded-md px-2 py-1 text-[12px] font-medium text-gray-600 hover:bg-gray-100">
            Today
          </button>
          <IconButton icon={ChevronRight} label="Next month" onClick={() => onMonth(shiftMonth(month, 1))} />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-muted">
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
                'flex aspect-square min-h-11 flex-col items-center justify-center rounded-lg text-[12.5px] font-semibold transition-transform hover:scale-[1.04]',
                d.status ? ATT_DAY_STYLE[d.status] : 'text-gray-300',
                d.date === today && 'ring-2 ring-navy-700 ring-offset-1'
              )}
            >
              {Number(d.date.slice(8))}
              {r?.checkIn && <span className="mt-0.5 text-[9.5px] font-medium opacity-80">{fmtMinutes(r.workedMinutes || 0).replace(' ', '')}</span>}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {LEGEND.map((s) => (
          <span key={s} className="flex items-center gap-1.5 text-[11.5px] text-gray-600">
            <span className={cx('size-3 rounded', ATT_DAY_STYLE[s])} />
            {STATUS_LABEL[s]}
          </span>
        ))}
      </div>
    </div>
  );
}
