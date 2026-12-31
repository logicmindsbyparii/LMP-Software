import { useState } from 'react';
import { Coffee, LogIn, LogOut, Play } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useApi, useTick } from '../hooks/useApi';
import { fmtHHMM, fmtMinutes, fmtTime, fmtLate } from '../lib/format';
import { Dial } from './Dial';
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
    <Card className={cx('flex flex-col overflow-hidden', compact && 'h-fit')}>
      <div className="deck flex flex-1 items-center justify-between gap-4 overflow-hidden px-6 pt-6 pb-5">
        <div className="flex h-full min-w-0 flex-col">
          <p className="flex items-center gap-2 text-[13px] font-bold">
            <span className={cx('diamond size-2', { idle: 'bg-white/50', working: 'bg-white', break: 'bg-amber-300', done: 'bg-brand-300' }[state])} />
            {{ idle: 'Not checked in', working: 'Working', break: 'On break', done: 'Checked out' }[state]}
          </p>
          <p className="figure mt-auto pt-6 text-[40px] leading-none whitespace-nowrap">{fmtMinutes(worked)}</p>
          <p className="mt-2.5 text-[13.5px] font-semibold text-brand-50">of {fmtMinutes(expected)} today</p>
          <p className="text-[13.5px] text-brand-100">{schedule ? `Shift ${fmtHHMM(schedule.start)} to ${fmtHHMM(schedule.end)}` : 'No shift set'}</p>
          {schedule?.oneDay && <p className="mt-1 text-[13px] font-bold text-white">{schedule.halfDay ? 'Half day today' : 'Changed for today only'}</p>}
        </div>
        <Dial onDark tone={state === 'break' ? 'sun' : 'light'} value={pct} size={124} label={`${Math.round(pct)}% of the shift worked`} />
      </div>
      <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
        {[
          ['Check in', rec?.checkIn ? fmtTime(rec.checkIn) : '—'],
          ['Breaks', fmtMinutes((rec?.breaks || []).reduce((s, b) => s + ((b.end ? new Date(b.end) : new Date()) - new Date(b.start)) / 60000, 0))],
          ['Check out', rec?.checkOut ? fmtTime(rec.checkOut) : '—'],
        ].map(([k, v]) => (
          <div key={k} className="px-4 py-3.5">
            <div className="text-[12px] font-semibold text-muted">{k}</div>
            <div className="mt-0.5 text-[14.5px] font-bold tabular">{v}</div>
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
        {rec?.checkIn && !rec.checkOut && (rec.status === 'late' || (rec.halfDay && rec.lateMinutes > 10)) && <p className="w-full text-[12px] text-amber-700">Checked in {fmtLate(rec.lateMinutes)} after shift start.</p>}
      </div>
    </Card>
  );
}
