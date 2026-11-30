import { useCallback, useEffect, useState } from 'react';
import { rotuloPerfil } from '../../domain/permissoes';
import { admin } from '../../services/api';
import type { Sessao } from '../../types';
import { Badge, Button, ConfirmDialog, Table, Td, Th } from '../../ui';
import { fmtDataHora, navegadorResumido } from '../../lib/format';

export function SessoesView() {
  const [lista, setLista] = useState<Sessao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [alvo, setAlvo] = useState<Sessao | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try { setErro(''); setLista(await admin.getSessoes()); } catch (e: any) { setErro(e.message); } finally { setCarregando(false); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const encerrar = async () => {
    if (!alvo) return;
    setOcupado(true);
    try { await admin.encerrarSessao(alvo.id); setAlvo(null); await carregar(); }
    catch (e: any) { setErro(e.message); setAlvo(null); }
    finally { setOcupado(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body text-ink-muted">{lista.length} acesso(s) em andamento. O acesso expira após 12 h sem uso.</p>
        <Button variant="secondary" onClick={carregar}>Atualizar</Button>
      </div>
      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
      {carregando ? <p className="text-body text-ink-muted">Carregando acessos…</p> : lista.length === 0 ? (
        <p className="text-body text-ink-muted">Nenhum acesso em andamento.</p>
      ) : (
        <Table>
          <thead>
            <tr><Th>Usuário</Th><Th>IP</Th><Th>Navegador</Th><Th>Iniciada</Th><Th>Último acesso</Th><Th><span className="sr-only">Ações</span></Th></tr>
          </thead>
          <tbody>
            {lista.map((s) => (
              <tr key={s.id}>
                <Td>
                  <div className="text-body-strong text-ink">{s.user_nome} {s.atual ? <Badge tone="brand" icon={false}>Você</Badge> : null}</div>
                  <div className="text-caption text-ink-muted font-mono">{s.login} · {rotuloPerfil(s.perfil)}</div>
                </Td>
                <Td className="font-mono text-caption">{s.ip || '—'}</Td>
                <Td className="text-caption">{navegadorResumido(s.user_agent)}</Td>
                <Td className="text-caption whitespace-nowrap">{fmtDataHora(s.criada_em)}</Td>
                <Td className="text-caption whitespace-nowrap">{fmtDataHora(s.ultimo_acesso)}</Td>
                <Td><div className="flex justify-end"><Button size="sm" variant="ghost" disabled={s.atual} onClick={() => setAlvo(s)}>Encerrar</Button></div></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {alvo ? (
        <ConfirmDialog title="Desconectar usuário" message={`${alvo.user_nome} será desconectado(a) imediatamente.`}
          confirmLabel="Desconectar" busy={ocupado} onConfirm={encerrar} onCancel={() => setAlvo(null)} />
      ) : null}
    </div>
  );
}
