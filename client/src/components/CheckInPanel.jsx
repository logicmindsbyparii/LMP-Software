import { useState } from 'react';
import { Coffee, LogIn, LogOut, Play, Timer } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useApi, useTick } from '../hooks/useApi';
import { fmtHHMM, fmtMinutes, fmtTime } from '../lib/format';
import { Button, Card, StatusBadge, cx, useConfirm } from './ui';

function liveMinutes(rec) {
  if (!rec?.checkIn) return 0;
  const end = rec.checkOut ? new Date(rec.checkOut) : new Date();
  const breaks = (rec.breaks || []).reduce((s, b) => s + ((b.end ? new Date(b.end) : end) - new Date(b.start)), 0);
  return Math.max(0, Math.round((end - new Date(rec.checkIn) - breaks) / 60000));
}

/** Employee check-in / break / check-out card. Times always come from the server clock. */
export default function CheckInPanel({ compact }) {
  const { data, setData, loading } = useApi('/attendance/today', { topics: ['attendance'] });
  const [busy, setBusy] = useState(null);
  const confirm = useConfirm();
  useTick(30000);

  const act = async (path, label) => {
    setBusy(path);
    try {
      const r = await api.post(`/attendance/${path}`);
      setData(r.data);
      toast.success(label);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const rec = data?.record;
  const schedule = data?.schedule;
  const onBreak = rec?.breaks?.some((b) => !b.end);
  const worked = liveMinutes(rec);
  const expected = schedule ? (Number(schedule.end.slice(0, 2)) * 60 + Number(schedule.end.slice(3))) - (Number(schedule.start.slice(0, 2)) * 60 + Number(schedule.start.slice(3))) : 0;
  const pct = expected ? Math.min(100, (worked / expected) * 100) : 0;
  const state = !rec?.checkIn ? 'idle' : rec.checkOut ? 'done' : onBreak ? 'break' : 'working';

  const checkOut = async () => {
    if (worked < expected && !(await confirm({ title: 'Check out now?', message: `You've worked ${fmtMinutes(worked)} of your ${fmtMinutes(expected)} shift. Checking out early will be recorded.`, confirmText: 'Check out', danger: false }))) return;
    act('check-out', 'Checked out – have a good evening!');
  };

  return (
    <Card className={cx('overflow-hidden', compact ? '' : '')}>
      <div className="relative bg-gradient-to-br from-navy-900 to-navy-700 px-5 py-5 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12.5px] text-navy-200">Today's shift</p>
            <p className="mt-0.5 text-[17px] font-semibold">{schedule ? `${fmtHHMM(schedule.start)} – ${fmtHHMM(schedule.end)}` : '—'}</p>
          </div>
          <span className={cx('rounded-full px-2.5 py-1 text-[11.5px] font-medium ring-1 ring-inset', {
            idle: 'bg-white/10 ring-white/20 text-navy-100',
            working: 'bg-emerald-400/15 ring-emerald-300/40 text-emerald-200',
            break: 'bg-amber-400/15 ring-amber-300/40 text-amber-200',
            done: 'bg-white/10 ring-white/20 text-navy-100',
          }[state])}>
            {{ idle: 'Not checked in', working: '● Working', break: 'On break', done: 'Checked out' }[state]}
          </span>
        </div>
        <div className="mt-5 flex items-end gap-2">
          <Timer className="mb-1 size-5 text-navy-300" />
          <span className="text-[34px] leading-none font-semibold tracking-tight tabular">{fmtMinutes(worked)}</span>
          <span className="mb-1 text-[12.5px] text-navy-300">/ {fmtMinutes(expected)}</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-[#5aa2f0] transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x divide-line border-b border-line text-center">
        {[
          ['Check in', rec?.checkIn ? fmtTime(rec.checkIn) : '—'],
          ['Breaks', fmtMinutes((rec?.breaks || []).reduce((s, b) => s + ((b.end ? new Date(b.end) : new Date()) - new Date(b.start)) / 60000, 0))],
          ['Check out', rec?.checkOut ? fmtTime(rec.checkOut) : '—'],
        ].map(([k, v]) => (
          <div key={k} className="px-2 py-3">
            <div className="text-[11px] tracking-wide text-muted uppercase">{k}</div>
            <div className="mt-0.5 text-[13.5px] font-semibold tabular">{v}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 p-4">
        {loading ? null : state === 'idle' ? (
          <Button size="lg" variant="success" icon={LogIn} className="flex-1" loading={busy === 'check-in'} onClick={() => act('check-in', 'Checked in – have a productive day!')}>
            Check in
          </Button>
        ) : state === 'done' ? (
          <div className="flex w-full items-center justify-between text-[13px]">
            <span className="text-muted">Shift complete · {fmtMinutes(rec.workedMinutes)}</span>
            <StatusBadge status={rec.status} />
          </div>
        ) : (
          <>
            {state === 'break' ? (
              <Button variant="secondary" size="lg" icon={Play} className="flex-1" loading={busy === 'break/end'} onClick={() => act('break/end', 'Welcome back!')}>
                End break
              </Button>
            ) : (
              <Button variant="secondary" size="lg" icon={Coffee} className="flex-1" loading={busy === 'break/start'} onClick={() => act('break/start', 'Break started')}>
                Start break
              </Button>
            )}
            <Button variant="danger" size="lg" icon={LogOut} className="flex-1" loading={busy === 'check-out'} onClick={checkOut}>
              Check out
            </Button>
          </>
        )}
        {rec?.checkIn && !rec.checkOut && rec.status === 'late' && <p className="w-full text-[12px] text-amber-700">Checked in {fmtMinutes(rec.lateMinutes)} after shift start.</p>}
      </div>
    </Card>
  );
}
