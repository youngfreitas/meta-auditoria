import { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { percentualCumprido, resumirCumprimento, ROTULO_RESUMO, type SituacaoResumo, type Totais } from '../domain/cumprimento';
import { periodoEncerrado } from '../domain/situacao';
import type { UnidadeQuadro, VisaoContrato } from '../types';
import { BarChart, Button, Card, Select } from '../ui';
import { Paginacao, paginar } from '../ui/Paginacao';

interface Props {
  contratoId: string;
  competenciaId: string;
  onSelectContrato: (id: string) => void;
  onSelectCompetencia: (id: string) => void;
  onNavigateTab: (tab: string) => void;
  /** Abre o Acompanhamento no contrato e na competência. */
  onAbrirAcompanhamento: (contratoId: string, competenciaId: string) => void;
}

const n = (v: number) => v.toLocaleString('pt-BR');
const curto = (nome: string) => { const [mes, ano] = nome.split('/'); return ano ? `${mes.slice(0, 3)}/${ano.slice(-2)}` : nome; };
type Filtro = 'todas' | SituacaoResumo;
const POR_PAGINA = 15;

function Selo({ situacao }: { situacao: SituacaoResumo }) {
  return <span className={`ma-vg-selo is-${situacao}`}>{ROTULO_RESUMO[situacao]}</span>;
}

/** Percentual com barra e a frase do que falta. */
function Andamento({ t }: { t: Totais }) {
  if (t.situacao === 'sem_meta') return <p className="ma-vg-andamento">Sem meta numérica neste mês.</p>;
  return (
    <div className={`ma-vg-andamento is-${t.situacao}`}>
      <div className="ma-vg-barra" role="progressbar" aria-valuenow={t.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Cumprimento"><span style={{ width: `${t.pct}%` }} /></div>
      <b>{t.pct}%</b>
      <p>{t.falta ? <>Faltam <strong>{n(t.falta)}</strong> · {t.atingidas} de {t.metas} metas atingidas</> : <>Todas as {t.metas} metas atingidas</>}</p>
    </div>
  );
}

/** Visão geral: quem cumpriu, quem não cumpriu e quanto falta, por mês, unidade e profissional. */
export function VisaoGeralView({ contratoId, competenciaId, onSelectContrato, onSelectCompetencia, onNavigateTab, onAbrirAcompanhamento }: Props) {
  const [contratos, setContratos] = useState<VisaoContrato[] | null>(null);
  const [quadro, setQuadro] = useState<{ id: string; unidades: UnidadeQuadro[]; encerrado: boolean } | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const [unidade, setUnidade] = useState('');
  const [profissional, setProfissional] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [pagina, setPagina] = useState(0);

  const contrato = contratos?.find((c) => c.id === contratoId) ?? contratos?.[0];
  const atual = contrato?.competencias.find((c) => c.id === competenciaId) ?? contrato?.competencias[0];

  useEffect(() => { api.getVisaoGeral().then(setContratos).catch((e) => setErro(e.message)); }, [tentativa]);
  useEffect(() => {
    if (!atual) return;
    let vale = true;
    setPagina(0);
    api.getQuadro(atual.id).then((q) => {
      if (!vale) return;
      const hoje = new Date().toLocaleDateString('sv-SE');
      const encerrado = atual.estado === 'encerrada' || (q.semanas.length > 0 && q.semanas.every((s) => periodoEncerrado(s.data_fim, hoje)));
      setQuadro({ id: atual.id, unidades: q.unidades, encerrado });
    }).catch((e) => { if (vale) setErro(e.message); });
    return () => { vale = false; };
  }, [atual?.id, tentativa]);

  const pronto = quadro && quadro.id === atual?.id ? quadro : null;
  const daUnidade = useMemo(() => (pronto?.unidades ?? []).filter((u) => !unidade || u.id === unidade), [pronto, unidade]);
  const profissionais = useMemo(() => [...new Map(daUnidade.flatMap((u) => u.cargos.flatMap((c) => c.profissionais.map((p) => [p.professional_id, p.nome_completo] as const))))]
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [daUnidade]);
  // Uma escolha que não existe no mês ou na unidade não filtra a tela.
  const pessoa = profissionais.some(([id]) => id === profissional) ? profissional : '';
  const resumo = useMemo(() => resumirCumprimento(daUnidade, !!pronto?.encerrado, pessoa), [daUnidade, pronto, pessoa]);

  if (erro) return <div className="ma-card ma-empty" role="alert"><p className="text-danger">{erro}</p><Button variant="secondary" onClick={() => { setErro(''); setTentativa((t) => t + 1); }}>Tentar novamente</Button></div>;
  if (!contratos) return <div className="ma-skeleton h-80" role="status" aria-label="Carregando a visão geral" />;
  if (!contrato || !atual) return <div className="ma-card ma-empty"><p>Nenhum contrato com competência cadastrada.</p><Button onClick={() => onNavigateTab('contratos')}>Abrir Contratos</Button></div>;

  const quantas = (s: SituacaoResumo) => resumo.unidades.filter((u) => u.situacao === s).length;
  const filtros: [Filtro, string, number][] = [
    ['todas', 'Todas', resumo.unidades.length],
    ['cumpriu', 'Cumpriram', quantas('cumpriu')],
    pronto?.encerrado ? ['nao_cumpriu', 'Não cumpriram', quantas('nao_cumpriu')] : ['em_andamento', 'Em andamento', quantas('em_andamento')],
    ...(quantas('sem_meta') ? [['sem_meta', 'Sem meta', quantas('sem_meta')] as [Filtro, string, number]] : []),
  ];
  const filtroAtivo = filtros.some(([id]) => id === filtro) ? filtro : 'todas';
  const lista = resumo.unidades.filter((u) => filtroAtivo === 'todas' || u.situacao === filtroAtivo);
  const pag = paginar(lista, pagina, POR_PAGINA);
  const t = resumo.total;
  const comps = contrato.competencias;

  return (
    <div className="flex flex-col gap-4">
      <div className="ma-card ma-filter-panel__fields">
        {contratos.length > 1 ? (
          <Select label="Contrato" value={contrato.id} onChange={(e) => onSelectContrato(e.target.value)}>
            {contratos.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
          </Select>
        ) : null}
        <Select label="Mês" value={atual.id} onChange={(e) => onSelectCompetencia(e.target.value)}>
          {comps.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Select>
        <Select label="Unidade" value={unidade} onChange={(e) => { setUnidade(e.target.value); setProfissional(''); setPagina(0); }}>
          <option value="">Todas as unidades</option>
          {(pronto?.unidades ?? []).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
        <Select label="Profissional" value={pessoa} onChange={(e) => { setProfissional(e.target.value); setPagina(0); }}>
          <option value="">Todos os profissionais</option>
          {profissionais.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
        </Select>
      </div>

      {!pronto ? <div className="ma-skeleton h-60" role="status" aria-label="Carregando o mês" /> : (
        <>
          <section className="ma-vg-resumo" aria-label={`Resumo de ${atual.nome}`}>
            <div className="ma-vg-numero is-destaque"><span>Cumprimento</span><strong>{t.metas ? `${t.pct}%` : '—'}</strong><small>{t.atingidas} de {t.metas} metas atingidas</small></div>
            <div className="ma-vg-numero"><span>Meta do mês</span><strong>{n(t.meta)}</strong></div>
            <div className="ma-vg-numero"><span>Produzido</span><strong>{n(t.produzido)}</strong></div>
            <div className={`ma-vg-numero ${t.falta ? 'is-falta' : ''}`}><span>Falta para cumprir</span><strong>{n(t.falta)}</strong></div>
          </section>
          <p className="text-caption text-ink-muted">
            {pronto.encerrado ? `${atual.nome} já terminou.` : `${atual.nome} ainda está em andamento.`} Produção acima de uma meta não compensa a falta em outra.
          </p>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Mostrar unidades">
            {filtros.map(([id, rotulo, qtd]) => (
              <Button key={id} size="sm" variant={filtroAtivo === id ? 'primary' : 'secondary'} aria-pressed={filtroAtivo === id} onClick={() => { setFiltro(id); setPagina(0); }}>{rotulo} ({qtd})</Button>
            ))}
          </div>

          {!lista.length ? <p className="ma-card text-body text-ink-muted">Nenhuma unidade neste filtro.</p> : (
            <ul className="ma-vg-lista">
              {pag.itens.map((u) => (
                <li key={`${u.id}-${pessoa}`}>
                  <details className={`ma-vg-unidade is-${u.situacao}`} open={!!pessoa || !!unidade}>
                    <summary>
                      <div className="ma-vg-nome"><strong>{u.nome}</strong><Selo situacao={u.situacao} /></div>
                      <Andamento t={u} />
                      <span className="ma-vg-abrir">Ver profissionais</span>
                    </summary>
                    <ul className="ma-vg-pessoas">
                      {u.profissionais.map((p) => {
                        const pendentes = p.atividades.filter((a) => a.falta > 0);
                        return (
                          <li key={p.id}>
                            <div className="ma-vg-nome"><span>{p.nome}</span><Selo situacao={p.situacao} /></div>
                            <Andamento t={p} />
                            {pendentes.length ? (
                              <ul className="ma-vg-faltas">
                                {pendentes.map((a) => <li key={a.id}><span>{a.descricao}</span><span>{n(a.produzido)} de {n(a.meta)} · faltam <b>{n(a.falta)}</b></span></li>)}
                              </ul>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
          )}
          <Paginacao atual={pag.atual} total={pag.total} onChange={setPagina} />
        </>
      )}

      <Card title="Cumprimento mês a mês" subtitle="Todas as unidades do contrato. Toque em um mês para ver os detalhes.">
        <BarChart label={`Cumprimento mês a mês de ${contrato.titulo}`} height={200} target={100}
          summary={`${atual.nome} selecionado.`}
          data={comps.map((c) => ({ label: c.nome, tick: curto(c.nome), value: !c.metas || !c.produzido ? null : percentualCumprido(c.meta_total, c.falta) }))}
          selectedIndex={comps.findIndex((c) => c.id === atual.id)} formatValue={(v) => `${v}%`}
          onSelect={(i) => onSelectCompetencia(comps[i].id)} />
      </Card>
      <div><Button iconRight="chevron-right" onClick={() => onAbrirAcompanhamento(contrato.id, atual.id)}>Abrir no Acompanhamento</Button></div>
    </div>
  );
}
