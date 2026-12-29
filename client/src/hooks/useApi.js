import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errMsg } from '../api/client';
import { useLiveTopics } from '../context/RealtimeContext';

/**
 * Fetch `path` (with `params`), keep it fresh when the server reports a change
 * in any of `topics`, and expose { data, loading, error, reload, setData }.
 */
export function useApi(path, { params, topics = [], enabled = true, initial } = {}) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(enabled && !!path);
  const [error, setError] = useState(null);
  const key = `${path}?${JSON.stringify(params || {})}`;
  const seq = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      if (!enabled || !path) return;
      const id = ++seq.current;
      if (!silent) setLoading(true);
      try {
        const r = await api.get(path, { params });
        if (id === seq.current) {
          setData(r.data);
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
    load();
  }, [load]);

  useLiveTopics(topics, () => load(true));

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
