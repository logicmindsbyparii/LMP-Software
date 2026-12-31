import { useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { useApi } from '../hooks/useApi';
import { dateKey, fmtDate, fmtHHMM, fmtTime, pad } from '../lib/format';
import { Avatar, Button, EmptyState, ErrorState, Input, Modal, PageLoader } from './ui';

/** The end of their shift, or now while the shift is still running. */
function likelyTime(rec) {
  const d = new Date();
  const now = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const end = rec.expectedOut || '18:00';
  return rec.date === dateKey() && now < end ? now : end;
}

/** Check-out for people who forgot it. For admins and people with `canSetTimes`. */
export default function CheckOutModal({ open, onClose, onSaved }) {
  const { data, loading, error, reload } = useApi(open ? '/attendance/open' : null, { topics: ['attendance'] });
  const [times, setTimes] = useState({});
  const [busy, setBusy] = useState(null);

  useEffect(() => { if (open) setTimes({}); }, [open]);

  const checkOut = async (rec) => {
    const time = times[rec._id] || likelyTime(rec);
    setBusy(rec._id);
    try {
      await api.put(`/attendance/open/${rec._id}`, { time });
      toast.success(`${rec.user?.name} checked out at ${fmtHHMM(time)}`);
      onSaved?.();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(null);
      reload(true);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Check out someone" subtitle="People who are checked in and have not checked out. Set the time they really left." footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading || !data ? <PageLoader /> : !data.length ? (
        <EmptyState compact icon={CircleCheck} title="Everyone has checked out" />
      ) : (
        <ul className="space-y-2.5">
          {data.map((rec) => (
            <li key={rec._id} className="well flex flex-wrap items-center gap-3 px-3 py-3">
              <Avatar user={rec.user} size={32} />
              <div className="min-w-0 flex-1 text-[13px]">
                <p className="truncate font-bold">{rec.user?.name}</p>
                <p className="text-[12px] text-muted">{rec.date === dateKey() ? 'Today' : fmtDate(rec.date, 'EEE, d MMM')}, in at {fmtTime(rec.checkIn)}</p>
              </div>
              <div className="flex items-center gap-2 max-sm:w-full">
                <Input type="time" aria-label={`Check-out time for ${rec.user?.name}`} className="sm:w-36" value={times[rec._id] || likelyTime(rec)} onChange={(e) => setTimes((t) => ({ ...t, [rec._id]: e.target.value }))} required />
                <Button loading={busy === rec._id} disabled={!!busy} onClick={() => checkOut(rec)} className="shrink-0">Check out</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
