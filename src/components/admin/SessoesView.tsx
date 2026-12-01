import { useCallback, useEffect, useState } from 'react';
import { rotuloPerfil } from '../../domain/permissoes';
import { admin } from '../../services/api';
import type { Sessao } from '../../types';
import { Avatar, Badge, Button, ConfirmDialog, Input } from '../../ui';
import { fmtDataHora, navegadorResumido } from '../../lib/format';

export function SessoesView() {
  const [lista, setLista] = useState<Sessao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [busca, setBusca] = useState('');
  const [alvo, setAlvo] = useState<Sessao | 'outras' | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try { setErro(''); setLista(await admin.getSessoes()); } catch (e: any) { setErro(e.message); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const encerrar = async () => {
    if (!alvo) return;
    setOcupado(true); setAviso('');
    try {
      if (alvo === 'outras') { const r = await admin.encerrarOutrasSessoes(); setAviso(`${r.encerradas} acesso(s) encerrado(s).`); }
      else await admin.encerrarSessao(alvo.id);
      setAlvo(null); await carregar();
    } catch (e: any) { setErro(e.message); setAlvo(null); }
    finally { setOcupado(false); }
  };

  const termo = busca.trim().toLocaleLowerCase('pt-BR');
  const visiveis = lista.filter((s) => !termo || `${s.user_nome} ${s.login} ${s.ip ?? ''}`.toLocaleLowerCase('pt-BR').includes(termo));
  const pessoas = new Set(lista.map((s) => s.user_id)).size;
  const outras = lista.filter((s) => !s.atual).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-ink-muted">{lista.length} acesso(s) de {pessoas} pessoa(s). O acesso expira após 12 h sem uso.</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={carregar}>Atualizar</Button>
          <Button size="sm" variant="secondary" disabled={!outras} onClick={() => setAlvo('outras')}>Encerrar todos os outros</Button>
        </div>
      </div>
      <Input label="Buscar por nome, login ou IP" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
      {aviso ? <p role="status" className="text-body text-success">{aviso}</p> : null}
      {carregando ? <p className="text-body text-ink-muted">Carregando acessos…</p> : visiveis.length === 0 ? (
        <p className="text-body text-ink-muted">Nenhum acesso encontrado.</p>
      ) : (
        <ul className="ma-adm-lista">
          {visiveis.map((s) => (
            <li key={s.id} className="ma-adm-linha">
              <Avatar name={s.user_nome} size={32} />
              <div className="ma-adm-linha__texto">
                <strong>{s.user_nome} {s.atual ? <Badge tone="brand" icon={false}>Este acesso</Badge> : null}</strong>
                <small>{s.login} · {rotuloPerfil(s.perfil)}</small>
              </div>
              <div className="ma-adm-linha__texto"><span>{navegadorResumido(s.user_agent)}</span><small>IP {s.ip || '—'}</small></div>
              <div className="ma-adm-linha__texto"><span>Visto em {fmtDataHora(s.ultimo_acesso)}</span><small>Entrou em {fmtDataHora(s.criada_em)}</small></div>
              <Button size="sm" variant="ghost" disabled={s.atual} onClick={() => setAlvo(s)}>Encerrar</Button>
            </li>
          ))}
        </ul>
      )}
      {alvo ? (
        <ConfirmDialog title={alvo === 'outras' ? 'Encerrar todos os outros acessos' : 'Desconectar usuário'}
          message={alvo === 'outras' ? `${outras} acesso(s) serão encerrados imediatamente. O seu continua.` : `${alvo.user_nome} será desconectado(a) imediatamente.`}
          confirmLabel="Desconectar" busy={ocupado} onConfirm={encerrar} onCancel={() => setAlvo(null)} />
      ) : null}
    </div>
  );
}
