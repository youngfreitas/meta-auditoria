import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth, EVENTO_SESSAO_EXPIRADA } from '../services/api';
import type { User } from '../types';
import { pode, type Permissao } from '../domain/permissoes';

interface AuthValue {
  user: User | null;
  /** true enquanto /api/auth/me ainda não respondeu. */
  loading: boolean;
  /** Checa a matriz de permissões do perfil logado (o servidor aplica a mesma regra). */
  pode: (permissao: Permissao) => boolean;
  login: (login: string, senha: string) => Promise<User>;
  logout: () => Promise<void>;
  trocarSenha: (atual: string, nova: string) => Promise<void>;
  atualizarConta: (dados: { nome: string; email_contato: string; telefone: string }) => Promise<void>;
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

  const atualizarConta = useCallback(async (dados: { nome: string; email_contato: string; telefone: string }) => {
    const { user: atualizado } = await auth.atualizarConta(dados);
    setUser(atualizado);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, loading, pode: (p: Permissao) => pode(user?.perfil, p), login, logout, trocarSenha, atualizarConta }),
    [user, loading, login, logout, trocarSenha, atualizarConta]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.');
  return v;
}
