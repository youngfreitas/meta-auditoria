import { useCallback, useEffect, useState } from 'react';
import { admin, type EventoAdmin, type ResumoAdmin } from '../../services/api';
import { Button, Card } from '../../ui';
import { nomeAcao } from '../../lib/auditoria';
import { fmtDataHora, fmtTamanho } from '../../lib/format';

function Eventos({ lista, vazio }: { lista: EventoAdmin[]; vazio: string }) {
  if (!lista.length) return <p className="text-body text-ink-muted">{vazio}</p>;
  return (
    <ul className="ma-adm-lista">
      {lista.map((e) => (
        <li key={e.id} className="ma-adm-linha">
          <div className="ma-adm-linha__texto"><strong>{nomeAcao(e.acao)}</strong><small>{e.user_nome}{e.ip ? ` · ${e.ip}` : ''}</small></div>
          <small className="whitespace-nowrap">{fmtDataHora(e.created_at)}</small>
        </li>
      ))}
    </ul>
  );
}

/** Painel do Admin: situação de usuários, acessos, segurança e banco. */
export function ResumoView({ onAbrir }: { onAbrir: (aba: string) => void }) {
  const [r, setR] = useState<ResumoAdmin | null>(null);
  const [erro, setErro] = useState('');
  const carregar = useCallback(() => { setErro(''); admin.getResumo().then(setR).catch((e) => setErro(e.message)); }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (erro) return <p role="alert" className="text-body text-danger">{erro}</p>;
  if (!r) return <p className="text-body text-ink-muted">Carregando painel…</p>;

  const copia = r.banco.copias[0];
  const indicadores = [
    { aba: 'usuarios', valor: `${r.usuarios.ativos}/${r.usuarios.total}`, rotulo: 'Usuários ativos' },
    { aba: 'sessoes', valor: r.sessoes_ativas, rotulo: 'Acessos em andamento' },
    { aba: 'auditoria', valor: r.alteracoes_7d, rotulo: 'Alterações em 7 dias' },
    { aba: 'auditoria', valor: r.falhas_login_7d, rotulo: 'Falhas de login em 7 dias', alerta: r.falhas_login_7d > 0 },
    { aba: 'dados', valor: fmtTamanho(r.banco.bytes), rotulo: `Banco · ${r.banco.tabelas} tabelas` },
  ];
  const pendencias = [
    r.usuarios.bloqueados ? { texto: `${r.usuarios.bloqueados} usuário(s) bloqueado(s).`, aba: 'usuarios' } : null,
    r.usuarios.troca_pendente ? { texto: `${r.usuarios.troca_pendente} usuário(s) ainda não trocaram a senha temporária.`, aba: 'usuarios' } : null,
    r.usuarios.sem_acesso ? { texto: `${r.usuarios.sem_acesso} usuário(s) ativo(s) sem acessar há mais de 30 dias.`, aba: 'usuarios' } : null,
    !copia ? { texto: 'Nenhuma cópia de segurança do banco foi encontrada.', aba: 'dados' }
      : Date.now() - Date.parse(copia.criada_em) > 7 * 864e5 ? { texto: `A última cópia de segurança é de ${fmtDataHora(copia.criada_em)}.`, aba: 'dados' } : null,
  ].filter((p) => p !== null);

  return (
    <div className="flex flex-col gap-4">
      <div className="ma-adm-kpis">
        {indicadores.map((i) => (
          <button key={i.rotulo} type="button" className={`ma-adm-kpi focus-ring ${i.alerta ? 'is-alerta' : ''}`} onClick={() => onAbrir(i.aba)}>
            <strong>{i.valor}</strong><span>{i.rotulo}</span>
          </button>
        ))}
      </div>
      <Card title="O que precisa de atenção" actions={<Button size="sm" variant="secondary" onClick={carregar}>Atualizar</Button>}>
        {pendencias.length ? (
          <ul className="ma-adm-lista">
            {pendencias.map((p) => <li key={p.texto} className="ma-adm-linha"><div className="ma-adm-linha__texto"><span>{p.texto}</span></div><Button size="sm" variant="ghost" onClick={() => onAbrir(p.aba)}>Ver</Button></li>)}
          </ul>
        ) : <p className="text-body text-ink-muted">Nada pendente.</p>}
      </Card>
      <div className="ma-adm-colunas">
        <Card title="Atividade recente" actions={<Button size="sm" variant="ghost" onClick={() => onAbrir('auditoria')}>Ver histórico</Button>}><Eventos lista={r.recentes} vazio="Nenhuma atividade registrada." /></Card>
        <Card title="Eventos de segurança"><Eventos lista={r.seguranca} vazio="Nenhum evento de segurança." /></Card>
      </div>
      <Card title="Quem mais registrou ações nos últimos 30 dias">
        {r.por_usuario.length ? (
          <ul className="ma-adm-lista">{r.por_usuario.map((u) => <li key={u.nome} className="ma-adm-linha"><div className="ma-adm-linha__texto"><strong>{u.nome}</strong></div><small>{u.acoes.toLocaleString('pt-BR')} ação(ões)</small></li>)}</ul>
        ) : <p className="text-body text-ink-muted">Sem ações no período.</p>}
      </Card>
    </div>
  );
}
