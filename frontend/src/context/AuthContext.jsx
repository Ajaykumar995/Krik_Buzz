import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('krikbuzz_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('krikbuzz_token'));
  const [loading, setLoading] = useState(Boolean(token));

  const persistAuth = useCallback((newToken, newUser) => {
    localStorage.setItem('krikbuzz_token', newToken);
    localStorage.setItem('krikbuzz_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('krikbuzz_token');
    localStorage.removeItem('krikbuzz_user');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    authAPI
      .me()
      .then((data) => {
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem('krikbuzz_user', JSON.stringify(data.user));
        }
      })
      .catch(() => {
        logout();
      })
      .finally(() => setLoading(false));
  }, [token, logout]);

  const login = async (email, password) => {
    const data = await authAPI.login({ email, password });
    persistAuth(data.token, data.user);
    return data.user;
  };

  const signup = async (name, email, password) => {
    const data = await authAPI.signup({ name, email, password });
    persistAuth(data.token, data.user);
    return data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user && token),
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
