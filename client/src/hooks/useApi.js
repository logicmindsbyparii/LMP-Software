import { useCallback, useEffect, useRef, useState } from 'react';
import { cached, cacheKey, errMsg, getShared, setCached } from '../api/client';
import { useLiveTopics } from '../context/RealtimeContext';

/**
 * Fetch `path` (with `params`), keep it fresh when the server reports a change
 * in any of `topics`, and expose { data, loading, error, reload, setData }.
 */
export function useApi(path, { params, topics = [], enabled = true, initial } = {}) {
  const key = cacheKey(path, params);
  const known = enabled && path ? cached(key) : undefined;
  const [data, setLocal] = useState(known !== undefined ? known : initial);
  const [loading, setLoading] = useState(enabled && !!path && known === undefined);
  const [error, setError] = useState(null);
  const seq = useRef(0);

  const load = useCallback(
    async (silent = false, share = false) => {
      if (!enabled || !path) return;
      const id = ++seq.current;
      const before = cached(key);
      if (before !== undefined && !silent) {
        setLocal(before);
        setLoading(false);
      } else if (!silent) setLoading(true);
      try {
        const fresh = await getShared(path, params, { share });
        if (id === seq.current) {
          setLocal(fresh);
          setError(null);
        }
      } catch (e) {
        if (id === seq.current) setError(errMsg(e));
      } finally {
        if (id === seq.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, enabled]
  );

  useEffect(() => {
    load(false, true);
  }, [load]);

  const setData = useCallback((next) => {
    setLocal((old) => {
      const value = typeof next === 'function' ? next(old) : next;
      setCached(key, value);
      return value;
    });
  }, [key]);

  useLiveTopics(topics, () => load(true, true));

  return { data, setData, loading, error, reload: load };
}

/** Re-render every `ms` – used for live clocks / timers. */
export function useTick(ms = 30000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}
