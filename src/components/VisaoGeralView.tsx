import { useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import type { VisaoContrato, VisaoCompetencia } from '../types';
import { Badge, BarChart, Button, Card, LineChart, Progress, Select, StatCard } from '../ui';

interface Props {
  /** Abre o Acompanhamento já no contrato e na competência escolhidos. */
  onAbrirAcompanhamento: (contratoId: string, competenciaId: string) => void;
}

const n = (v: number) => v.toLocaleString('pt-BR');
const dinheiro = (v?: number | null) => (v ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) : 'não informado');
const data = (d?: string | null) => (d ? d.split('-').reverse().join('/') : 'Não informado');
const curto = (s: string, m = 14) => (s.length > m ? `${s.slice(0, m - 1)}…` : s.replace(/^(UBS|Unidade|Centro de)\s+/i, ''));
const ESTADO: Record<string, { tone: 'success' | 'warning' | 'neutral'; label: string }> = {
  aberta: { tone: 'success', label: 'Aberta' }, em_preparacao: { tone: 'warning', label: 'Em preparação' }, encerrada: { tone: 'neutral', label: 'Encerrada' },
};
const tomPct = (p: number) => (p >= 50 ? 'brand' : 'warning') as 'brand' | 'warning';

function diasRestantes(fim?: string | null): number | null {
  if (!fim) return null;
  const d = Math.ceil((new Date(`${fim}T23:59:59`).getTime() - Date.now()) / 86400000);
  return d;
}

function melhorCompetencia(c: VisaoContrato): VisaoCompetencia | undefined {
  return c.competencias.find((x) => x.estado === 'aberta') ?? [...c.competencias].reverse().find((x) => x.estado !== 'em_preparacao' || x.profissionais > 0) ?? c.competencias[c.competencias.length - 1];
}

function ContratoCard({ contrato, onAbrir }: { contrato: VisaoContrato; onAbrir: (compId: string) => void }) {
  const [compId, setCompId] = useState(melhorCompetencia(contrato)?.id ?? '');
  const comp = contrato.competencias.find((c) => c.id === compId);
  const dias = diasRestantes(contrato.vigencia_fim);
  const evolucao = contrato.competencias.map((c) => ({ label: c.nome.split('/')[0].slice(0, 3), pct: c.pct, prod: c.produzido }));
  const tipo = ({ contrato_gestao: 'Contrato de gestão', convenio: 'Convênio' } as Record<string, string>)[contrato.tipo || 'contrato_gestao'] || 'Contrato';
  return (
    <Card
      title={contrato.titulo}
      subtitle={`${tipo} · ${contrato.numero_processo}${contrato.entidade ? ` · ${contrato.entidade}` : ''}`}
      actions={comp ? <Button icon="clipboard-check" onClick={() => onAbrir(comp.id)}>Abrir acompanhamento</Button> : null}
    >
      <div className="flex flex-wrap items-center gap-2 mb-5">
        {dias === null
          ? <Badge tone="warning">Vigência a confirmar</Badge>
          : <Badge tone={dias < 0 ? 'danger' : dias < 90 ? 'warning' : 'success'}>{dias < 0 ? 'Vigência encerrada' : dias < 90 ? `Vence em ${dias} dia(s)` : 'Vigente'}</Badge>}
        <Badge tone="neutral" icon={false}>Vigência {data(contrato.vigencia_inicio)} a {data(contrato.vigencia_fim)}</Badge>
        <Badge tone="neutral" icon={false}>{contrato.unidades} unidade(s)</Badge>
        <Badge tone="neutral" icon={false}>{contrato.aditivos} aditivo(s) · {contrato.apostilamentos} apostilamento(s)</Badge>
        <Badge tone="neutral" icon={false}>{contrato.enquadrados} profissional(is) enquadrado(s)</Badge>
        <Badge tone="neutral" icon={false}>Valor mensal {dinheiro(contrato.valor_mensal)}</Badge>
      </div>

      {contrato.competencias.length === 0 ? <p className="text-body text-ink-muted">Este contrato ainda não tem competências cadastradas.</p> : (
        <>
          <div className="flex flex-wrap items-end gap-3 mb-4">
            <Select label="Competência" value={compId} onChange={(e) => setCompId(e.target.value)} fieldClassName="min-w-[200px]">
              {contrato.competencias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Select>
            {comp ? <div className="pb-2"><Badge tone={ESTADO[comp.estado].tone} icon={ESTADO[comp.estado].tone === 'neutral' ? false : undefined}>{ESTADO[comp.estado].label}</Badge></div> : null}
          </div>

          {comp ? (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatCard label="Profissionais" value={n(comp.profissionais)} icon="users" />
                <StatCard label="Cumprimento das metas" value={`${comp.pct}%`} icon="trending-up" />
                <StatCard label="Metas atingidas" value={`${comp.atingidas} de ${comp.metas}`} icon="circle-check" />
                <StatCard label="Produzido no mês" value={n(comp.produzido)} icon="chart-column" />
              </div>
              {comp.lancamentos_pendentes > 0 ? <p className="text-caption text-ink-muted">{n(comp.lancamentos_pendentes)} lançamento(s) semanal(is) ainda sem valor informado.</p> : null}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-body-strong text-ink mb-2">Cumprimento por competência (%)</h3>
                  {evolucao.length > 1 ? (
                    <LineChart data={evolucao} series={[{ key: 'pct', name: 'Cumprimento (%)' }]} formatValue={(v) => `${v}%`} formatTick={(v) => `${v}%`} label="Cumprimento das metas por competência" />
                  ) : <p className="text-caption text-ink-muted">Precisa de pelo menos duas competências para mostrar a evolução.</p>}
                </div>
                <div>
                  <h3 className="text-body-strong text-ink mb-2">Meta e produção por unidade</h3>
                  {comp.por_unidade.length ? (
                    <BarChart data={comp.por_unidade.slice(0, 6).map((u) => ({ label: curto(u.unidade), meta: u.meta_total, produzido: u.produzido }))}
                      series={[{ key: 'meta', name: 'Meta do mês' }, { key: 'produzido', name: 'Produzido' }]} label="Meta e produção por unidade" />
                  ) : <p className="text-caption text-ink-muted">Sem profissionais vinculados nesta competência.</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-body-strong text-ink mb-3">Cumprimento por unidade</h3>
                  <div className="flex flex-col gap-3">
                    {comp.por_unidade.map((u) => <Progress key={u.unidade} value={u.pct} tone={tomPct(u.pct)} caption={`${u.unidade} · ${u.profissionais} prof.`} />)}
                    {!comp.por_unidade.length ? <p className="text-caption text-ink-muted">—</p> : null}
                  </div>
                </div>
                <div>
                  <h3 className="text-body-strong text-ink mb-3">Atividades com maior meta</h3>
                  <div className="flex flex-col gap-3">
                    {comp.por_atividade.map((a) => <Progress key={a.atividade} value={a.pct} tone={tomPct(a.pct)} caption={`${a.atividade} · ${n(a.produzido)} de ${n(a.meta_total)}`} />)}
                    {!comp.por_atividade.length ? <p className="text-caption text-ink-muted">—</p> : null}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

export function VisaoGeralView({ onAbrirAcompanhamento }: Props) {
  const [contratos, setContratos] = useState<VisaoContrato[] | null>(null);
  const [erro, setErro] = useState('');
  useEffect(() => { api.getVisaoGeral().then(setContratos).catch((e) => setErro(e.message)); }, []);

  const resumo = useMemo(() => {
    const atuais = (contratos ?? []).map(melhorCompetencia).filter(Boolean) as VisaoCompetencia[];
    const meta = atuais.reduce((s, c) => s + c.meta_total, 0), prod = atuais.reduce((s, c) => s + c.produzido, 0);
    return { contratos: contratos?.length ?? 0, profissionais: atuais.reduce((s, c) => s + c.profissionais, 0), pct: meta > 0 ? Math.min(100, Math.round((prod / meta) * 100)) : 0, produzido: prod };
  }, [contratos]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-heading-1 text-ink">Visão geral</h1>
        <p className="text-body-lg text-ink-muted">Situação de cada contrato e convênio: pessoas, metas, produção e vigência.</p>
      </div>
      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
      {!contratos && !erro ? <p className="text-body text-ink-muted" role="status">Carregando indicadores…</p> : null}
      {contratos ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Contratos e convênios" value={n(resumo.contratos)} icon="file-text" />
            <StatCard label="Profissionais (mês atual)" value={n(resumo.profissionais)} icon="users" />
            <StatCard label="Cumprimento geral" value={`${resumo.pct}%`} icon="trending-up" />
            <StatCard label="Produzido (mês atual)" value={n(resumo.produzido)} icon="chart-column" />
          </div>
          {contratos.length === 0 ? <p className="text-body text-ink-muted">Nenhum contrato cadastrado.</p> : null}
          {contratos.map((c) => <ContratoCard key={c.id} contrato={c} onAbrir={(compId) => onAbrirAcompanhamento(c.id, compId)} />)}
        </>
      ) : null}
    </div>
  );
}
