import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, errMsg } from '../api/client';
import { pushState, syncPush, turnOffPush, turnOnPush } from '../lib/push';
import { Button, Card, CardHeader } from './ui';

const HELP = {
  on: 'On for this device. You get an alert even when the software is closed.',
  off: 'Off on this device.',
  ask: 'Get an alert on this device, even when the software is closed.',
  blocked: 'Blocked in this browser. Click the icon left of the web address, set Notifications to Allow, then reload this page.',
  install: 'On iPhone: tap Share, then Add to Home Screen. Open Logic Minds from the new icon and turn notifications on there.',
  unsupported: 'This browser cannot show notifications. Use Chrome or Edge.',
};

function usePush() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushState().then(setState).catch(() => setState('unsupported'));
  }, []);
  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
      setState(await pushState());
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const on = () => run(async () => {
    const s = await turnOnPush();
    if (s === 'on') toast.success('Notifications are on');
    else if (s === 'blocked') toast.error(HELP.blocked);
  });
  return { state, busy, on, off: () => run(() => turnOffPush({ forGood: true })), test: () => run(() => api.post('/push/test')) };
}

/** Asks once per device to turn notifications on, and opens the right page when one is clicked. */
export function PushBanner() {
  const { state, busy, on } = usePush();
  const navigate = useNavigate();
  const [hidden, setHidden] = useState(() => localStorage.getItem('push_later') === '1');

  useEffect(() => {
    syncPush().catch(() => {});
    const onMessage = (e) => e.data?.open && navigate(e.data.open);
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (hidden || !['ask', 'install'].includes(state)) return null;
  const later = () => {
    localStorage.setItem('push_later', '1');
    setHidden(true);
  };
  return (
    <div className="mx-auto max-w-[1560px] px-4 pt-3 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-brand-600 px-5 py-3.5 text-[14px] font-semibold text-white">
        <BellRing className="size-[18px] shrink-0" />
        <span className="min-w-0 flex-1">{state === 'ask' ? 'Turn on notifications to get alerts even when the software is closed.' : HELP.install}</span>
        {state === 'ask' && <Button variant="light" size="sm" loading={busy} onClick={on}>Turn on</Button>}
        <button type="button" onClick={later} aria-label="Not now" className="rounded-md p-1.5 hover:bg-white/15"><X className="size-4" /></button>
      </div>
    </div>
  );
}

export function PushCard() {
  const { state, busy, on, off, test } = usePush();
  return (
    <Card className="h-fit">
      <CardHeader icon={BellRing} title="Notifications on this device" />
      <div className="space-y-4 px-5 pb-5">
        <p className="text-[14px] text-muted">{HELP[state] || 'Checking…'}</p>
        <div className="flex flex-wrap gap-2">
          {['ask', 'off'].includes(state) && <Button loading={busy} onClick={on}>Turn on</Button>}
          {state === 'on' && <><Button variant="secondary" loading={busy} onClick={test}>Send a test</Button><Button variant="ghost" disabled={busy} onClick={off}>Turn off</Button></>}
        </div>
      </div>
    </Card>
  );
}
