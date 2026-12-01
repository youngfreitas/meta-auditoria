import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { admin } from '../../services/api';
import { useAuth } from '../../auth/AuthContext';
import type { UsuarioAdmin } from '../../types';
import { Avatar, Badge, Button, ConfirmDialog, Input, Modal, Select } from '../../ui';
import { fmtDataHora } from '../../lib/format';
import { PERFIS as PERFIS_LISTA, ROTULO_PERFIL, DESCRICAO_PERFIL, rotuloPerfil, type Perfil } from '../../domain/permissoes';

type Edicao = { id?: string; nome: string; email: string; cargo: string; perfil: Perfil; perfilOriginal?: Perfil; senha: string };

const PERFIS: { valor: Perfil; rotulo: string; descricao: string }[] = PERFIS_LISTA.map((valor) => ({
  valor, rotulo: ROTULO_PERFIL[valor], descricao: DESCRICAO_PERFIL[valor],
}));

/** Senha aleatória segura (16 caracteres, com maiúsculas, minúsculas, números e símbolos), via CSPRNG do navegador. */
function gerarSenhaSegura(): string {
  const grupos = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%&*?+-='];
  const todos = grupos.join('');
  const sorteio = (max: number) => {
    const limite = Math.floor(0x100000000 / max) * max; // evita viés de módulo
    const buf = new Uint32Array(1);
    do { crypto.getRandomValues(buf); } while (buf[0] >= limite);
    return buf[0] % max;
  };
  const chars = grupos.map((g) => g[sorteio(g.length)]);
  while (chars.length < 16) chars.push(todos[sorteio(todos.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = sorteio(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}
type Acao = { tipo: 'excluir' | 'bloquear' | 'redefinir'; usuario: UsuarioAdmin };

const cargoDoPerfil = (p: Perfil) => PERFIS.find((x) => x.valor === p)!.rotulo;

export function UsuariosView() {
  const { user: eu } = useAuth();
  const [lista, setLista] = useState<UsuarioAdmin[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erroForm, setErroForm] = useState('');
  const [acao, setAcao] = useState<Acao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [senhaTemp, setSenhaTemp] = useState<{ nome: string; senha: string; novo: boolean } | null>(null);

  const [busca, setBusca] = useState('');
  const [fPerfil, setFPerfil] = useState('');
  const [fSituacao, setFSituacao] = useState('');

  const carregar = useCallback(async () => {
    try {
      setErro('');
      setLista(await admin.getUsuarios());
    } catch (e: any) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (!edicao || ocupado) return;
    setErroForm('');
    setOcupado(true);
    try {
      if (edicao.id) {
        await admin.atualizarUsuario(edicao.id, { nome: edicao.nome, email: edicao.email, cargo: edicao.cargo });
        if (edicao.perfilOriginal && edicao.perfil !== edicao.perfilOriginal) await admin.alterarPerfil(edicao.id, edicao.perfil);
      } else {
        const r = await admin.criarUsuario({ nome: edicao.nome, email: edicao.email, cargo: cargoDoPerfil(edicao.perfil), perfil: edicao.perfil, senha: edicao.senha });
        setSenhaTemp({ nome: r.user.nome, senha: r.senha_temporaria, novo: true });
      }
      setEdicao(null);
      await carregar();
    } catch (err: any) {
      setErroForm(err.message);
    } finally {
      setOcupado(false);
    }
  };

  const confirmar = async () => {
    if (!acao) return;
    setOcupado(true);
    try {
      if (acao.tipo === 'excluir') await admin.excluirUsuario(acao.usuario.id);
      if (acao.tipo === 'bloquear') await admin.bloquear(acao.usuario.id);
      if (acao.tipo === 'redefinir') {
        const r = await admin.redefinirSenha(acao.usuario.id);
        setSenhaTemp({ nome: acao.usuario.nome, senha: r.senha_temporaria, novo: false });
      }
      setAcao(null);
      await carregar();
    } catch (e: any) {
      setErro(e.message);
      setAcao(null);
    } finally {
      setOcupado(false);
    }
  };

  const desbloquear = async (u: UsuarioAdmin) => {
    try { await admin.desbloquear(u.id); await carregar(); } catch (e: any) { setErro(e.message); }
  };

  const status = (u: UsuarioAdmin) =>
    !u.ativo ? <Badge tone="danger">Bloqueado</Badge>
    : u.bloqueado ? <Badge tone="warning">Bloqueio temporário</Badge>
    : u.trocar_senha ? <Badge tone="warning">Troca de senha pendente</Badge>
    : <Badge tone="success">Ativo</Badge>;

  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const visiveis = lista.filter((u) => (!termo || `${u.nome} ${u.email}`.toLocaleLowerCase('pt-BR').includes(termo))
    && (!fPerfil || u.perfil === fPerfil)
    && (!fSituacao || (fSituacao === 'troca' ? !!u.trocar_senha : fSituacao === 'bloqueado' ? !u.ativo || u.bloqueado : !!u.ativo && !u.bloqueado)));

  const textos: Record<Acao['tipo'], { titulo: string; msg: (n: string) => string; botao: string }> = {
    excluir: { titulo: 'Excluir usuário', msg: (n) => `${n} perderá o acesso e as sessões serão encerradas. O histórico de auditoria é mantido.`, botao: 'Excluir' },
    bloquear: { titulo: 'Bloquear usuário', msg: (n) => `${n} será desconectado e não poderá entrar até ser desbloqueado.`, botao: 'Bloquear' },
    redefinir: { titulo: 'Redefinir senha', msg: (n) => `Uma senha temporária será gerada para ${n}. As sessões atuais serão encerradas e a troca será obrigatória no próximo acesso.`, botao: 'Redefinir senha' },
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-ink-muted">{lista.length} usuário(s). Usuários novos entram com o perfil escolhido e uma senha temporária aleatória.</p>
        <Button icon="plus" onClick={() => { setErroForm(''); setEdicao({ nome: '', email: '', cargo: '', perfil: 'acompanhamento', senha: gerarSenhaSegura() }); }}>Novo usuário</Button>
      </div>

      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}

      <div className="ma-filter-panel__fields">
        <Input label="Buscar por nome ou login" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <Select label="Perfil" value={fPerfil} onChange={(e) => setFPerfil(e.target.value)}>
          <option value="">Todos os perfis</option>
          {PERFIS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
        </Select>
        <Select label="Situação" value={fSituacao} onChange={(e) => setFSituacao(e.target.value)}>
          <option value="">Todas</option>
          <option value="ativo">Ativos</option>
          <option value="bloqueado">Bloqueados</option>
          <option value="troca">Troca de senha pendente</option>
        </Select>
      </div>

      {carregando ? <p className="text-body text-ink-muted">Carregando usuários…</p> : visiveis.length === 0 ? <p className="text-body text-ink-muted">Nenhum usuário neste filtro.</p> : (
        <ul className="ma-adm-lista">
          {visiveis.map((u) => {
            const souEu = u.id === eu?.id;
            const isOperador = u.perfil === 'operador';
            return (
              <li key={u.id} className="ma-adm-linha">
                <Avatar name={u.nome} size={32} />
                <div className="ma-adm-linha__texto">
                  <strong>{u.nome}{souEu ? ' (você)' : ''}</strong>
                  <small>{u.cargo} · {u.email}</small>
                </div>
                <div className="ma-adm-linha__selos">
                  <Badge tone={isOperador ? 'brand' : 'neutral'} icon={false}>{rotuloPerfil(u.perfil)}</Badge>
                  {status(u)}
                </div>
                <div className="ma-adm-linha__texto">
                  <span>{u.ultimo_login ? `Último acesso ${fmtDataHora(u.ultimo_login)}` : 'Nunca acessou'}</span>
                  <small>{u.sessoes_ativas} sessão(ões) · criado em {fmtDataHora(u.criado_em)}</small>
                </div>
                <div className="ma-adm-linha__acoes">
                  <Button size="sm" variant="ghost" onClick={() => { setErroForm(''); setEdicao({ id: u.id, nome: u.nome, email: u.email, cargo: u.cargo, perfil: u.perfil, perfilOriginal: u.perfil, senha: '' }); }}>Editar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setAcao({ tipo: 'redefinir', usuario: u })}>Redefinir senha</Button>
                  {!u.ativo || u.bloqueado
                    ? <Button size="sm" variant="ghost" onClick={() => desbloquear(u)}>Desbloquear</Button>
                    : <Button size="sm" variant="ghost" disabled={souEu} onClick={() => setAcao({ tipo: 'bloquear', usuario: u })}>Bloquear</Button>}
                  {!isOperador ? <Button size="sm" variant="ghost" onClick={() => setAcao({ tipo: 'excluir', usuario: u })}>Excluir</Button> : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {edicao ? (
        <Modal title={edicao.id ? 'Editar usuário' : 'Novo usuário'} size="md" onClose={() => setEdicao(null)}
          footer={<><Button variant="secondary" onClick={() => setEdicao(null)}>Cancelar</Button>
            <Button type="submit" form="form-usuario" disabled={ocupado || !edicao.nome.trim() || !edicao.email.trim() || !edicao.cargo.trim() || (!edicao.id && !edicao.senha)}>Salvar</Button></>}>
          <form id="form-usuario" onSubmit={salvar} className="flex flex-col gap-4" noValidate>
            <Input label="Nome completo" value={edicao.nome} onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })} autoFocus />
            <Input label="Login" value={edicao.email} onChange={(e) => setEdicao({ ...edicao, email: e.target.value })} autoComplete="off" />
            {edicao.id ? (
              <>
                <Input label="Cargo" value={edicao.cargo} onChange={(e) => setEdicao({ ...edicao, cargo: e.target.value })} error={erroForm || undefined} />
                <Select label="Perfil de acesso" value={edicao.perfil} disabled={edicao.id === eu?.id}
                  onChange={(e) => setEdicao({ ...edicao, perfil: e.target.value as Perfil })}
                  hint={edicao.id === eu?.id ? 'Você não pode alterar o seu próprio perfil.' : `${PERFIS.find((x) => x.valor === edicao.perfil)?.descricao} A sessão do usuário é encerrada ao trocar o perfil.`}>
                  {PERFIS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
                </Select>
              </>
            ) : (
              <>
                <Select label="Perfil de acesso" value={edicao.perfil} onChange={(e) => setEdicao({ ...edicao, perfil: e.target.value as Perfil, cargo: cargoDoPerfil(e.target.value as Perfil) })}
                  hint={PERFIS.find((x) => x.valor === edicao.perfil)?.descricao}>
                  {PERFIS.map((p) => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}
                </Select>
                <div className="flex flex-col gap-2">
                  <label className="ma-field__label" htmlFor="senha-gerada">Senha temporária</label>
                  <div className="flex items-center gap-2">
                    <code id="senha-gerada" className="flex-1 text-title bg-surface-sunken rounded-md px-4 py-3 select-all tracking-wider break-all">{edicao.senha}</code>
                    <Button type="button" variant="secondary" onClick={() => setEdicao({ ...edicao, senha: gerarSenhaSegura() })}>Gerar outra</Button>
                  </div>
                  <span className="text-caption text-ink-muted">Gerada aleatoriamente. Será exibida de novo ao salvar; a troca é obrigatória no primeiro acesso.</span>
                  {erroForm ? <span role="alert" className="text-caption text-danger">{erroForm}</span> : null}
                </div>
              </>
            )}
          </form>
        </Modal>
      ) : null}

      {acao ? (
        <ConfirmDialog title={textos[acao.tipo].titulo} message={textos[acao.tipo].msg(acao.usuario.nome)}
          confirmLabel={textos[acao.tipo].botao} busy={ocupado} onConfirm={confirmar} onCancel={() => setAcao(null)} />
      ) : null}

      {senhaTemp ? (
        <Modal title={senhaTemp.novo ? 'Usuário criado' : 'Senha redefinida'} size="sm" onClose={() => setSenhaTemp(null)}
          footer={<Button onClick={() => setSenhaTemp(null)}>Concluir</Button>}>
          <p className="text-body text-ink-muted">Senha temporária de <strong className="text-ink">{senhaTemp.nome}</strong>. Ela é exibida somente agora; entregue-a por um canal seguro. A troca é obrigatória no primeiro acesso.</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-title bg-surface-sunken rounded-md px-4 py-3 select-all tracking-wider">{senhaTemp.senha}</code>
            <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(senhaTemp.senha)}>Copiar</Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
