import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import { api } from '../api/client';

const RealtimeContext = createContext(null);

export function RealtimeProvider({ children }) {
  const { token } = useAuth();
  const listeners = useRef(new Set());
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState(0);
  const [notifVersion, setNotifVersion] = useState(0);

  const refreshUnread = useCallback(() => {
    api.get('/notifications', { params: { limit: 1 } }).then((r) => setUnread(r.data.unread)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    refreshUnread();
    const socket = io({ auth: { token }, transports: ['websocket', 'polling'] });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('data:changed', ({ topics }) => listeners.current.forEach((l) => l(topics)));
    socket.on('notification', (n) => {
      setUnread((u) => u + 1);
      setNotifVersion((v) => v + 1);
      toast(n.title + (n.message ? ` — ${n.message}` : ''), { icon: '🔔', duration: 5000 });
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
      if (!changed.some((c) => wanted.includes(c))) return;
      clearTimeout(t);
      t = setTimeout(() => cb.current(), 350);
    });
    return () => {
      clearTimeout(t);
      off();
    };
  }, [key, subscribe]);
}
