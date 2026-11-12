import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth, EVENTO_SESSAO_EXPIRADA } from '../services/api';
import type { User } from '../types';

interface AuthValue {
  user: User | null;
  /** true enquanto /api/auth/me ainda não respondeu. */
  loading: boolean;
  isDev: boolean;
  login: (login: string, senha: string) => Promise<User>;
  logout: () => Promise<void>;
  trocarSenha: (atual: string, nova: string) => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let vivo = true;
    auth.me().then((u) => { if (vivo) setUser(u); }).catch(() => {}).finally(() => { if (vivo) setLoading(false); });
    const expirou = () => setUser(null);
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, expirou);
    return () => { vivo = false; window.removeEventListener(EVENTO_SESSAO_EXPIRADA, expirou); };
  }, []);

  const login = useCallback(async (l: string, s: string) => {
    const u = await auth.login(l, s);
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    try { await auth.logout(); } finally { setUser(null); }
  }, []);

  const trocarSenha = useCallback(async (atual: string, nova: string) => {
    await auth.trocarSenha(atual, nova);
    setUser((u) => (u ? { ...u, trocar_senha: 0 } : u));
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, loading, isDev: user?.perfil === 'dev', login, logout, trocarSenha }),
    [user, loading, login, logout, trocarSenha]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return v;
}
