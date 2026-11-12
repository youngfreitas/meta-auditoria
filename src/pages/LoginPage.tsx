import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { Lock, User } from 'lucide-react';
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
    <div className="ma-page ma-login min-h-screen flex flex-col">
      <img src="/brand/prefeitura-ubatuba.png" alt="" aria-hidden="true" className="ma-login__marca" />
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md flex flex-col items-center text-center">
          <div className="ma-login__logos">
            <img src="/brand/horizontal-cor.svg" alt="Meta Auditoria" className="h-11 w-auto dark:hidden" />
            <img src="/brand/horizontal-negativo.svg" alt="Meta Auditoria" className="h-11 w-auto hidden dark:block" />
            <span className="h-11 w-px bg-line" aria-hidden="true" />
            <img src="/brand/prefeitura-ubatuba.png" alt="Prefeitura de Ubatuba" className="h-14 w-auto" />
          </div>
          <p className="ma-login__kicker">Secretaria Municipal de Saúde · Ubatuba</p>
          <h1 className="text-heading-1 sm:text-display-md text-ink mb-2">Acompanhamento de Metas</h1>
          <p className="text-body-lg text-ink-muted mb-8">Metas, produção e contratos da rede de saúde em um só lugar.</p>

          <form onSubmit={enviar} className="ma-card ma-login__card flex flex-col gap-5 w-full text-left" noValidate>
            <div>
              <h2 className="text-title text-ink">Entrar</h2>
              <p className="text-caption text-ink-muted">Use o login e a senha fornecidos pela coordenação.</p>
            </div>
            <Input label="Login" name="login" icon={User} autoComplete="username" autoFocus value={usuario}
              onChange={(e) => setUsuario(e.target.value)} placeholder="Seu login" required />
            <Input label="Senha" name="senha" type="password" icon={Lock} autoComplete="current-password" value={senha}
              onChange={(e) => setSenha(e.target.value)} placeholder="Sua senha" required
              error={erro || undefined} />
            <Button type="submit" size="lg" disabled={enviando || !usuario || !senha}>
              {enviando ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        </div>
      </main>
      <footer className="relative z-10 px-4 py-6 text-center text-caption text-ink-muted">
        Prefeitura de Ubatuba · SMS · Contrato de Gestão 69/2025
      </footer>
    </div>
  );
}
