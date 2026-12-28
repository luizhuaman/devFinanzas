import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  authApi,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSession = useCallback(async () => {
    if (!getAccessToken() && !getRefreshToken()) {
      setLoading(false);
      return;
    }
    try {
      const me = await authApi.me();
      setUser(me.user);
    } catch {
      clearTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  function resetUserUiPreferences() {
    window.localStorage.removeItem('df_mercado_fav');
  }

  async function login(email, password) {
    const data = await authApi.login(email, password);
    resetUserUiPreferences();
    setTokens(data);
    setUser(data.user);
    return data.user;
  }

  async function register(nombre, email, password) {
    const data = await authApi.register(nombre, email, password);
    resetUserUiPreferences();
    setTokens(data);
    setUser(data.user);
    return data.user;
  }

  function logout() {
    clearTokens();
    resetUserUiPreferences();
    setUser(null);
    if (window.location.hash !== '#/login') {
      window.location.hash = '#/login';
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, reload: loadSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
