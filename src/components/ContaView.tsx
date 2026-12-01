import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthContext';
import { rotuloPerfil } from '../domain/permissoes';
import { Button, Card, Input } from '../ui';

/** Configurações da própria conta. */
export function ContaView({ onAlterarSenha }: { onAlterarSenha: () => void }) {
  const { user, atualizarConta } = useAuth();
  const [nome, setNome] = useState(user?.nome ?? '');
  const [email, setEmail] = useState(user?.email_contato ?? '');
  const [telefone, setTelefone] = useState(user?.telefone ?? '');
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [google, setGoogle] = useState(false);
  if (!user) return null;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setSalvando(true); setMsg(null);
    try { await atualizarConta({ nome, email_contato: email, telefone }); setMsg({ ok: true, texto: 'Dados salvos.' }); }
    catch (err: any) { setMsg({ ok: false, texto: err.message }); }
    finally { setSalvando(false); }
  };

  return (
    <div className="ma-adm-colunas">
      <Card title="Seus dados">
        <form onSubmit={salvar} className="flex flex-col gap-4" noValidate>
          <Input label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
          <Input label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <Input label="Telefone" type="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} autoComplete="tel" />
          <p className="text-caption text-ink-muted">Login: {user.email} · {user.cargo} · perfil {rotuloPerfil(user.perfil)}. Login, cargo e perfil são alterados pelo Operador.</p>
          {msg ? <p role={msg.ok ? 'status' : 'alert'} className={`text-body ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.texto}</p> : null}
          <div><Button type="submit" disabled={salvando || !nome.trim()}>{salvando ? 'Salvando…' : 'Salvar dados'}</Button></div>
        </form>
      </Card>
      <div className="flex flex-col gap-4">
        <Card title="Senha" subtitle="Gera uma senha temporária; a nova é definida no próximo acesso.">
          <div><Button variant="secondary" onClick={onAlterarSenha}>Alterar senha</Button></div>
        </Card>
        <Card title="Conta Google" subtitle="Para entrar no sistema com o Google.">
          <div><Button variant="secondary" onClick={() => setGoogle(true)}>Vincular conta Google</Button></div>
          {google ? <p role="status" className="text-body text-ink-muted mt-3">O acesso com Google ainda não foi configurado.</p> : null}
        </Card>
      </div>
    </div>
  );
}
