import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { turnOffPush } from '../lib/push';
import { api, clearCache, TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);
const USER_KEY = 'compy_user';

/** The signed-in person from last time: the app opens at once while /auth/me checks the account. */
function savedUser() {
  try {
    return localStorage.getItem(TOKEN_KEY) ? JSON.parse(localStorage.getItem(USER_KEY)) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(savedUser);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [loading, setLoading] = useState(!!token && !user);

  useEffect(() => {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  }, [user]);

  useEffect(() => {
    if (!token) return;
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch((e) => {
        // A dropped connection should not sign out someone who is already in.
        if (e.response?.status !== 401 && savedUser()) return;
        setUser(null);
        localStorage.removeItem(TOKEN_KEY);
        setToken(null);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const login = useCallback(async (identifier, password) => {
    const { data } = await api.post('/auth/login', { identifier, password });
    clearCache();
    localStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    // Stop alerts on this device first, but never keep someone from signing out.
    await Promise.race([turnOffPush().catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
    clearCache();
    localStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(() => {
    const role = user?.role;
    const deptCode = user?.department?.code;
    return {
      user,
      setUser,
      token,
      loading,
      login,
      logout,
      isAdmin: role === 'admin',
      isManager: role === 'manager',
      isStaff: role === 'admin' || role === 'manager', // can manage others
      deptCode,
    };
  }, [user, token, loading, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
