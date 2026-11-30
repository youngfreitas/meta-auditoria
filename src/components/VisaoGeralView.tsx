import { useEffect, useState } from 'react';
import { ChevronDown, EllipsisVertical, FileText } from 'lucide-react';
import { api } from '../services/api';
import type { InconsistenciasResumo, Unit, VisaoCompetencia, VisaoContrato } from '../types';
import { Badge, BarChart, Button, Card, Icon, IconButton, Sparkline, StatCard, Table, Td, Th, useDismiss } from '../ui';

interface Props {
  contratoId: string;
  competenciaId: string;
  onSelectContrato: (id: string) => void;
  onSelectCompetencia: (id: string) => void;
  resumo: InconsistenciasResumo | null;
  resumoCarregando: boolean;
  onNavigateTab: (tab: string, subtab?: string, filtro?: string) => void;
  /** Abre o Acompanhamento no contrato, na competência e, quando conhecido, no lote. */
  onAbrirAcompanhamento: (contratoId: string, competenciaId: string, loteId?: string) => void;
}

const n = (v: number) => v.toLocaleString('pt-BR');
const pctDe = (prod: number, meta: number) => (meta > 0 ? Math.min(100, Math.round((prod / meta) * 100)) : 0);
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (chave: number) => `${MESES[(chave % 100) - 1]}/${String(Math.floor(chave / 100)).slice(-2)}`;
const curto = (nome: string) => { const [mes, ano] = nome.split('/'); return ano ? `${mes.slice(0, 3)}/${ano.slice(-2)}` : nome; };
/** Nada produzido e ainda há lançamentos em aberto: período sem dado (diferente de zero informado). */
const semDado = (c: VisaoCompetencia) => c.metas === 0 || (c.produzido === 0 && c.lancamentos_pendentes > 0);
const tom = (p: number) => (p >= 80 ? 'success' : p >= 50 ? 'warning' : 'danger') as 'success' | 'warning' | 'danger';

/** Soma a rede por mês: mesma competência (ano/mês) de todos os contratos. */
function serieDaRede(contratos: VisaoContrato[]) {
  const meses = new Map<number, { chave: number; profissionais: number; meta: number; produzido: number; vazio: boolean }>();
  for (const ct of contratos) {
    for (const c of ct.competencias) {
      const chave = c.ano * 100 + c.mes;
      const m = meses.get(chave) ?? { chave, profissionais: 0, meta: 0, produzido: 0, vazio: true };
      m.profissionais += c.profissionais; m.meta += c.meta_total; m.produzido += c.produzido; m.vazio = m.vazio && semDado(c);
      meses.set(chave, m);
    }
  }
  return [...meses.values()].sort((a, b) => a.chave - b.chave);
}

function MenuUnidade({ unidade, onAbrir }: { unidade: string; onAbrir: () => void }) {
  const { aberto, setAberto, ref } = useDismiss();
  return (
    <div className="relative inline-block" ref={ref}>
      <IconButton icon={EllipsisVertical} label={`Ações de ${unidade}`} size="sm" aria-expanded={aberto} onClick={() => setAberto(!aberto)} />
      {aberto ? (
        <div className="ma-popover">
          <button type="button" className="ma-menuitem" autoFocus onClick={onAbrir}>Abrir acompanhamento</button>
        </div>
      ) : null}
    </div>
  );
}

function Esqueleto() {
  return (
    <div className="grid gap-4 @3xl:grid-cols-3" role="status" aria-label="Carregando indicadores">
      {[1, 2, 3].map((i) => <div key={i} className="ma-skeleton h-36" />)}
      <div className="ma-skeleton h-80 @3xl:col-span-2" /><div className="ma-skeleton h-80" />
    </div>
  );
}

const SEVERIDADES = [
  { chave: 'criticas', rotulo: 'Críticas', cor: '#EF4444' },
  { chave: 'altas', rotulo: 'Altas', cor: '#F59E0B' },
  { chave: 'medias', rotulo: 'Médias', cor: '#02C3BD' },
] as const;

function Alertas({ resumo, carregando, onAbrir }: { resumo: InconsistenciasResumo | null; carregando: boolean; onAbrir: () => void }) {
  const ordem = { critica: 0, alta: 1, media: 2 } as Record<string, number>;
  const itens = [...(resumo?.itens ?? [])].sort((a, b) => (ordem[a.severidade] ?? 3) - (ordem[b.severidade] ?? 3)).slice(0, 3);
  return (
    <Card tone="dark" className="flex flex-col !bg-[var(--ma-alert-panel)]" title="Alertas da competência"
      actions={resumo?.total ? <span className={`ma-count ${resumo.criticas > 0 ? 'is-danger' : ''}`}>{resumo.total > 99 ? '99+' : resumo.total}</span> : null}>
      {carregando && !resumo ? <p className="ma-empty" role="status">Carregando alertas…</p> : !resumo ? <p className="ma-empty">Não foi possível carregar os alertas.</p> : (
        <>
          <dl className="grid grid-cols-3 gap-2 mb-4">
            {SEVERIDADES.map((s) => (
              <div key={s.chave} className="rounded-md bg-surface-sunken px-3 py-2">
                <dt className="flex items-center gap-1.5 text-[11px] text-ink-muted"><span className="size-2 rounded-full" style={{ background: s.cor }} />{s.rotulo}</dt>
                <dd className="text-metric text-ink">{n(resumo[s.chave])}</dd>
              </div>
            ))}
          </dl>
          {itens.length === 0 ? <p className="ma-empty">Nenhuma pendência nesta competência.</p> : (
            <ul className="flex flex-col divide-y divide-line mb-4">
              {itens.map((i) => (
                <li key={i.id} className="py-2.5">
                  <p className="text-body-strong text-ink">{i.titulo}</p>
                  <p className="text-caption text-ink-muted">{[i.entidade_nome, i.unidade_nome].filter(Boolean).join(' · ')}</p>
                </li>
              ))}
            </ul>
          )}
          <Button className="mt-auto w-full" onClick={onAbrir} iconRight="chevron-right">Ver inconsistências</Button>
        </>
      )}
    </Card>
  );
}

export function VisaoGeralView({ contratoId, competenciaId, onSelectContrato, onSelectCompetencia, resumo, resumoCarregando, onNavigateTab, onAbrirAcompanhamento }: Props) {
  const [contratos, setContratos] = useState<VisaoContrato[] | null>(null);
  const [unidades, setUnidades] = useState<Unit[]>([]);
  const [lotes, setLotes] = useState<Record<string, string[]>>({});
  const [erro, setErro] = useState('');
  const [previa, setPrevia] = useState<number | null>(null);

  const carregar = () => {
    setErro('');
    api.getVisaoGeral().then(setContratos).catch((e) => setErro(e.message));
    // Só servem para abrir a unidade direto no lote certo; sem eles o app pede o lote.
    Promise.all([api.getUnidades(), api.getContratos()]).then(([us, cs]) => {
      setUnidades(us);
      setLotes(Object.fromEntries(cs.map((c) => [c.id, (c.lots ?? []).map((l) => l.id)])));
    }).catch((e) => console.error('Erro ao carregar unidades:', e));
  };
  useEffect(carregar, []);

  if (erro) return <div className="ma-card ma-empty" role="alert"><p className="text-danger">{erro}</p><Button variant="secondary" onClick={carregar}>Tentar novamente</Button></div>;
  if (!contratos) return <Esqueleto />;
  const contrato = contratos.find((c) => c.id === contratoId) ?? contratos[0];
  if (!contrato) return <div className="ma-card ma-empty"><p>Nenhum contrato cadastrado.</p><Button onClick={() => onNavigateTab('contratos')}>Abrir Contratos</Button></div>;

  const comps = contrato.competencias;
  const selecionado = Math.max(0, comps.findIndex((c) => c.id === competenciaId));
  const atual: VisaoCompetencia | undefined = comps[selecionado];
  const visivel = comps[previa ?? selecionado] ?? atual;
  if (!atual || !visivel) return <div className="ma-card ma-empty"><p>Este contrato ainda não tem competências cadastradas.</p><Button onClick={() => onNavigateTab('contratos')}>Abrir Contratos</Button></div>;

  const rede = serieDaRede(contratos);
  const iRede = rede.findIndex((m) => m.chave === atual.ano * 100 + atual.mes);
  const mes = rede[iRede];
  const anterior = rede.slice(0, iRede).reverse().find((m) => !m.vazio);
  const variacao = anterior && anterior.produzido > 0 && !mes.vazio ? Math.round(((mes.produzido - anterior.produzido) / anterior.produzido) * 100) : null;
  // Mini-barras: até 12 períodos terminando no selecionado.
  const janela = rede.slice(Math.max(0, iRede - 11), iRede + 1);
  const barras = (valor: (m: (typeof rede)[number]) => number) => ({ values: janela.map((m) => (m.vazio ? null : valor(m))), selectedIndex: janela.length - 1 });
  const abrir = () => onAbrirAcompanhamento(contrato.id, atual.id);

  const idxVisivel = previa ?? selecionado;
  const abaixo = visivel.metas - visivel.atingidas;
  const loteDa = (nome: string) => unidades.find((u) => u.nome === nome && lotes[contrato.id]?.includes(u.lote_id))?.lote_id;

  return (
    <div className="flex flex-col gap-6">
      {contratos.length > 1 ? <p className="text-caption text-ink-muted -mb-3">Indicadores somam os {contratos.length} contratos; gráfico e tabela mostram {contrato.titulo}.</p> : null}
      <section className="grid gap-4 @2xl:grid-cols-2 @4xl:grid-cols-[1.35fr_1fr_1.15fr]" aria-label="Indicadores do mês">
        <StatCard tone="hero" className="@2xl:col-span-2 @4xl:col-span-1" label="Cumprimento geral"
          value={mes.vazio ? '—' : `${pctDe(mes.produzido, mes.meta)}%`}
          bars={{ ...barras((m) => pctDe(m.produzido, m.meta)), max: 100 }}
          onClick={abrir} actionLabel="Cumprimento geral: abrir o acompanhamento" />
        <StatCard label="Profissionais" value={n(mes.profissionais)} icon="users" onClick={abrir} actionLabel="Profissionais: abrir o acompanhamento" />
        <StatCard label="Produzido no mês" value={mes.vazio ? '—' : n(mes.produzido)} bars={barras((m) => m.produzido)}
          delta={variacao === null ? undefined : `${variacao > 0 ? '+' : ''}${variacao}%`} deltaLabel={anterior ? `vs. ${nomeMes(anterior.chave)}` : undefined}
          trend={variacao !== null && variacao < 0 ? 'down' : 'up'} onClick={abrir} actionLabel="Produzido no mês: abrir o acompanhamento" />
      </section>

      <div className="grid gap-4 @4xl:grid-cols-3">
        <Card className="@4xl:col-span-2" title="Cumprimento por competência" subtitle="Percentual da meta; a linha pontilhada marca 100%."
          actions={contratos.length > 1 ? (
            <label className="ma-pillselect">
              <Icon name={FileText} size={16} />
              <select aria-label="Contrato do gráfico" value={contrato.id} onChange={(e) => onSelectContrato(e.target.value)}>
                {contratos.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
              </select>
              <Icon name={ChevronDown} size={16} />
            </label>
          ) : null}>
          <BarChart label={`Cumprimento por competência de ${contrato.titulo}`} height={260} target={100}
            summary={`${atual.nome}: ${semDado(atual) ? 'sem lançamentos' : `${atual.pct}% da meta`}.`}
            data={comps.map((c) => ({ label: c.nome, tick: curto(c.nome), value: semDado(c) ? null : c.pct }))}
            selectedIndex={selecionado} formatValue={(v) => `${v}%`} onPreview={setPrevia}
            onSelect={(i) => onSelectCompetencia(comps[i].id)} />
        </Card>
        <Card tone="accent" className="flex flex-col" title="Metas atingidas" subtitle={comps[idxVisivel].nome}>
          <p className="flex items-baseline gap-2">
            <span className="text-display-xl tabular-nums text-ink">{n(visivel.atingidas)}</span>
            <span className="text-title text-ink-muted">de {n(visivel.metas)}</span>
          </p>
          <dl className="flex flex-col divide-y divide-line mt-3 mb-4">
            {[['Atingidas', visivel.atingidas], ['Abaixo da meta', abaixo], ['Lançamentos pendentes', visivel.lancamentos_pendentes]].map(([rotulo, valor]) => (
              <div key={rotulo} className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-body text-ink-muted">{rotulo}</dt><dd className="text-heading-3 tabular-nums text-ink">{n(valor as number)}</dd>
              </div>
            ))}
          </dl>
          <Button variant="dark" className="mt-auto w-full" iconRight="chevron-right" onClick={() => onAbrirAcompanhamento(contrato.id, visivel.id)}>Ver no acompanhamento</Button>
        </Card>
      </div>

      <div className="grid gap-4 @5xl:grid-cols-3">
        <Card className="@container @5xl:col-span-2 !overflow-visible" title="Produção por unidade" subtitle={`${contrato.titulo} · ${visivel.nome}`}>
          {visivel.por_unidade.length === 0 ? <p className="ma-empty">Sem profissionais vinculados nesta competência.</p> : (
            <Table className="ma-units">
              <thead><tr><Th style={{ width: '27%' }}>Unidade</Th><Th numeric style={{ width: '9%' }}>Prof.</Th><Th numeric style={{ width: '12%' }}>Meta</Th><Th numeric style={{ width: '15%' }}>Produzido</Th><Th style={{ width: '17%' }}>Tendência</Th><Th style={{ width: '12%' }}>Cumpr.</Th><Th style={{ width: 60 }}><span className="sr-only">Ações</span></Th></tr></thead>
              <tbody>
                {visivel.por_unidade.map((u) => {
                  const abrirUnidade = () => onAbrirAcompanhamento(contrato.id, visivel.id, loteDa(u.unidade));
                  const historico = comps.slice(0, idxVisivel + 1).map((c) => {
                    const x = c.por_unidade.find((p) => p.unidade === u.unidade);
                    return x && !semDado(c) ? x.pct : null;
                  });
                  return (
                    <tr key={u.unidade}>
                      <Td><button type="button" className="focus-ring rounded-xs text-left font-semibold text-ink underline-offset-4 hover:underline cursor-pointer min-h-10" onClick={abrirUnidade}>{u.unidade}</button></Td>
                      <Td numeric>{n(u.profissionais)}</Td>
                      <Td numeric>{n(u.meta_total)}</Td>
                      <Td numeric>{semDado(visivel) ? '—' : n(u.produzido)}</Td>
                      <Td><Sparkline values={historico} label={`Tendência de ${u.unidade}`} /></Td>
                      <Td>{semDado(visivel) ? <Badge>Sem dado</Badge> : <Badge tone={tom(u.pct)} icon={false}>{u.pct}%</Badge>}</Td>
                      <Td><MenuUnidade unidade={u.unidade} onAbrir={abrirUnidade} /></Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
        <Alertas resumo={resumo} carregando={resumoCarregando} onAbrir={() => onNavigateTab('inconsistencias')} />
      </div>
    </div>
  );
}
