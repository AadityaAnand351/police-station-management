import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState('');
  // After an explicit logout the next sign-in starts at the dashboard, not the previous page.
  const [signedOut, setSignedOut] = useState(false);

  // Restore a persisted session on load.
  useEffect(() => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, []);

  // Any 401 from the API (expired or revoked token) ends the session.
  useEffect(() => {
    const onEnded = (e) => {
      setUser(null);
      setSessionNotice(
        e.detail?.code === 'TOKEN_EXPIRED'
          ? 'Your session has expired. Please sign in again.'
          : 'Your session has ended. Please sign in again.'
      );
    };
    window.addEventListener('pcims:session-ended', onEnded);
    return () => window.removeEventListener('pcims:session-ended', onEnded);
  }, []);

  const login = useCallback(async (email, password) => {
    const r = await api.post('/auth/login', { email, password });
    tokenStore.set(r.data.token);
    setSessionNotice('');
    setSignedOut(false);
    setUser(r.data.user);
    return r.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      /* token may already be invalid */
    }
    tokenStore.clear();
    setSignedOut(true);
    setUser(null);
    setSessionNotice('You have been signed out.');
  }, []);

  const replaceToken = useCallback((token, u) => {
    tokenStore.set(token);
    setUser(u);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, logout, replaceToken, sessionNotice, setSessionNotice, signedOut }),
    [user, loading, login, logout, replaceToken, sessionNotice, signedOut]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
