import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import { api } from '../api/client';
import { readable } from '../lib/format';

const RealtimeContext = createContext(null);
const REALTIME = import.meta.env.VITE_REALTIME !== 'off';

export function RealtimeProvider({ children }) {
  const { token } = useAuth();
  const listeners = useRef(new Set());
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState(0);
  const [notifVersion, setNotifVersion] = useState(0);

  const refreshUnread = useCallback(() => {
    api.get('/notifications', { params: { limit: 1 } }).then((r) => setUnread(r.data.unread)).catch(() => {});
  }, []);

  // Hosts without WebSockets (Vercel) build with VITE_REALTIME=off: check for changes once a minute instead.
  useEffect(() => {
    if (!token || REALTIME) return;
    let last = null;
    const poll = async (refreshPages) => {
      if (document.hidden) return;
      try {
        const { data } = await api.get('/notifications', { params: { limit: 1 } });
        setConnected(true);
        setUnread(data.unread);
        const newest = data.items?.[0];
        if (last !== null && data.unread > last) {
          setNotifVersion((v) => v + 1);
          if (newest?.title) toast(newest.title + (newest.message ? ` — ${readable(newest.message)}` : ''), { icon: '🔔', duration: 5000 });
        }
        last = data.unread;
        if (refreshPages) listeners.current.forEach((l) => l(['*']));
      } catch {
        setConnected(false);
      }
    };
    poll(false);
    const id = setInterval(() => poll(true), 60_000);
    const onVisible = () => !document.hidden && poll(true);
    document.addEventListener('visibilitychange', onVisible);
    const onPush = (e) => e.data?.refresh && poll(true);
    navigator.serviceWorker?.addEventListener('message', onPush);
    return () => {
      clearInterval(id);
      navigator.serviceWorker?.removeEventListener('message', onPush);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [token]);

  useEffect(() => {
    if (!token || !REALTIME) return;
    refreshUnread();
    const socket = io({ auth: { token }, transports: ['websocket', 'polling'] });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('data:changed', ({ topics }) => listeners.current.forEach((l) => l(topics)));
    socket.on('notification', (n) => {
      setUnread((u) => u + 1);
      setNotifVersion((v) => v + 1);
      toast(n.title + (n.message ? ` — ${readable(n.message)}` : ''), { icon: '🔔', duration: 5000 });
    });
    return () => socket.disconnect();
  }, [token, refreshUnread]);

  const subscribe = useCallback((fn) => {
    listeners.current.add(fn);
    return () => listeners.current.delete(fn);
  }, []);

  return (
    <RealtimeContext.Provider value={{ connected, subscribe, unread, setUnread, refreshUnread, notifVersion }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export const useRealtime = () => useContext(RealtimeContext);

/** Run `callback` (debounced) whenever the server reports a change in one of `topics`. */
export function useLiveTopics(topics, callback) {
  const { subscribe } = useRealtime();
  const cb = useRef(callback);
  cb.current = callback;
  const key = topics.join(',');
  useEffect(() => {
    if (!key) return;
    let t;
    const wanted = key.split(',');
    const off = subscribe((changed) => {
      if (!changed.includes('*') && !changed.some((c) => wanted.includes(c))) return;
      clearTimeout(t);
      t = setTimeout(() => cb.current(), 350);
    });
    return () => {
      clearTimeout(t);
      off();
    };
  }, [key, subscribe]);
}
