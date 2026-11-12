import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Button, Input } from '../ui';

export function LoginPage() {
  const { login } = useAuth();
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    setErro('');
    setEnviando(true);
    try {
      await login(usuario, senha);
    } catch (err: any) {
      setErro(err?.message || 'Não foi possível entrar. Tente novamente.');
      setSenha('');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="ma-page min-h-screen flex flex-col">
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-5 mb-10">
            <img src="/brand/horizontal-cor.svg" alt="Meta Auditoria" className="h-12 w-auto dark:hidden" />
            <img src="/brand/horizontal-negativo.svg" alt="Meta Auditoria" className="h-12 w-auto hidden dark:block" />
            <span className="h-12 w-px bg-line" aria-hidden="true" />
            <img src="/brand/prefeitura-ubatuba.png" alt="Prefeitura de Ubatuba" className="h-14 w-auto" />
          </div>
          <h1 className="text-heading-1 sm:text-display-lg text-ink mb-2">Entrar</h1>
          <p className="text-body-lg text-ink-muted mb-8">Acompanhe metas, produção e contratos da rede em um só lugar.</p>

          <form onSubmit={enviar} className="ma-card flex flex-col gap-5" noValidate>
            <Input label="Login" name="login" autoComplete="username" autoFocus value={usuario}
              onChange={(e) => setUsuario(e.target.value)} placeholder="Seu login" required />
            <Input label="Senha" name="senha" type="password" autoComplete="current-password" value={senha}
              onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" required
              error={erro || undefined} />
            <Button type="submit" size="lg" disabled={enviando || !usuario || !senha}>
              {enviando ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        </div>
      </main>
      <footer className="px-4 py-6 text-center text-caption text-ink-muted">
        SMS Ubatuba · Contrato de Gestão 69/2025
      </footer>
    </div>
  );
}
