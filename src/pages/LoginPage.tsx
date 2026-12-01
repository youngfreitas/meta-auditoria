import { Marca } from '../ui/Marca';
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
  const [google, setGoogle] = useState(false);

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
    <div className="ma-login">
      <section className="ma-login__intro">
        <Marca />
        <h1>Metas da rede de saúde</h1>
        <p>Produção e contratos da Secretaria Municipal de Saúde de Ubatuba.</p>
      </section>
      <main className="ma-login__side">
          <form onSubmit={enviar} className="ma-card ma-login__card flex flex-col justify-center gap-5 w-full text-left" noValidate>
            <div>
              <h2 className="text-ink mb-2">Entrar</h2>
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
            <Button type="button" variant="secondary" size="lg" onClick={() => setGoogle(true)}>Entrar com o Google</Button>
            {google ? <p role="status" className="text-caption text-ink-muted text-center">O acesso com Google ainda não foi configurado.</p> : null}
          </form>
        <p className="text-caption text-ink-muted text-center">Prefeitura de Ubatuba · Secretaria Municipal de Saúde</p>
      </main>
    </div>
  );
}
