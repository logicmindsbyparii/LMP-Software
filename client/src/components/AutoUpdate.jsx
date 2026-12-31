import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';

/* global __BUILD__ */
const KEY = 'updated_to';

/** Load the new version. Tried once per version, so a slow roll-out can never cause a reload loop. */
function updateTo(build) {
  try {
    if (sessionStorage.getItem(KEY) === build) return false;
    sessionStorage.setItem(KEY, build);
  } catch {
    return false;
  }
  location.reload();
  return true;
}

// A page file from the previous version is gone after an update: load the new version instead of failing.
window.addEventListener('vite:preloadError', (e) => {
  if (updateTo(`missing-file-after-${__BUILD__}`)) e.preventDefault();
});

/**
 * Checks every minute, and when the tab is opened again, whether a newer version is live.
 * It refreshes by itself, but never while someone is typing or has a window open: then it
 * waits for the next page change and offers a button meanwhile.
 */
export default function AutoUpdate() {
  const { pathname } = useLocation();
  const typed = useRef(false);
  const waiting = useRef(null);

  useEffect(() => {
    typed.current = false;
    if (waiting.current) updateTo(waiting.current);
  }, [pathname]);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    const onInput = () => { typed.current = true; };
    const busy = () => typed.current || !!document.querySelector('[role="dialog"]');
    const check = async () => {
      if (document.hidden) return;
      try {
        const { build } = await (await fetch('/version.json', { cache: 'no-store' })).json();
        if (!build || build === __BUILD__) return;
        if (!busy()) {
          updateTo(build);
          return;
        }
        if (waiting.current === build) return;
        waiting.current = build;
        toast((t) => (
          <span className="flex items-center gap-3">
            A new version is ready.
            <button type="button" className="font-bold text-brand-700 hover:underline" onClick={() => { toast.dismiss(t.id); location.reload(); }}>Refresh</button>
          </span>
        ), { id: 'new-version', duration: Infinity });
      } catch {
        // offline: try again next time
      }
    };
    document.addEventListener('input', onInput, true);
    document.addEventListener('visibilitychange', check);
    const id = setInterval(check, 60_000);
    return () => {
      document.removeEventListener('input', onInput, true);
      document.removeEventListener('visibilitychange', check);
      clearInterval(id);
    };
  }, []);

  return null;
}
