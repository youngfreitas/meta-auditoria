import { useState, type ClipboardEvent } from 'react';
import { BookOpen, Check, Clock, Minus, Pencil, X } from 'lucide-react';
import { periodoEncerrado, situacaoAtividade, ROTULO_SITUACAO, type SituacaoAtividade } from '../domain/situacao';
import { normalizarProducao } from '../domain/lancamento';
import type { AtividadeCalculada } from '../types';
import { Badge, Button } from '../ui';
import { LegendaMetaModal } from './LegendaMetaModal';

const icone: Record<SituacaoAtividade, typeof Check> = {
  atingida: Check,
  nao_atingida: X,
  em_andamento: Clock,
  sem_meta: Minus,
};

/** Data local de hoje em AAAA-MM-DD. */
const hojeISO = () => new Date().toLocaleDateString('sv-SE');

interface Props {
  atividade: AtividadeCalculada;
  semanas: { numero: number; data_inicio: string; data_fim: string }[];
  draft: Record<string, string>;
  somenteLeitura: boolean;
  onChange: (id: string, semana: number, value: string) => void;
  /** Chamado ao sair do campo (ou Enter): é aqui que o valor é gravado. */
  onCommit: (id: string, semana: number) => void;
  onPaste: (event: ClipboardEvent<HTMLInputElement>, id: string, semanas: number[]) => void;
  onAjustar?: () => void;
}

const diaMes = (data: string) => data.split('-').slice(1).reverse().join('/');
const numero = (n: number | null | undefined) => n == null ? '—' : n.toLocaleString('pt-BR');

export function ProductionActivity({ atividade, semanas, draft, somenteLeitura, onChange, onCommit, onPaste, onAjustar }: Props) {
  const resumo = atividade.is_total_resumo === 1;
  const hoje = hojeISO();
  const status = situacaoAtividade({
    metaMensal: atividade.meta_mensal,
    quantidadeReferencia: atividade.quantidade_referencia,
    producaoMensal: atividade.producaoMensal,
    encerrado: somenteLeitura || (semanas.length > 0 && semanas.every((w) => periodoEncerrado(w.data_fim, hoje))),
  });
  const StatusIcon = icone[status];
  const percentual = atividade.cumprimentoPercentual;
  const [legenda, setLegenda] = useState(false);

  return (
    <article className={`ma-activity is-${status}`}>
      <header className="ma-activity__head">
        <div>
          <h6>{atividade.descricao_atividade}</h6>
          <p>Referência {numero(atividade.quantidade_referencia)} · <span className="capitalize">{atividade.periodicidade}</span></p>
        </div>
        <div className="ma-activity__tags">
          {atividade.meta_avulsa_id ? <Badge tone="warning" icon={false}>Fora do contrato</Badge> : null}
          {resumo ? <Badge icon={false}>Resumo</Badge> : null}
          <span className={`ma-status is-${status}`}>
            <StatusIcon size={16} strokeWidth={2.75} aria-hidden="true" />
            {ROTULO_SITUACAO[status]}
          </span>
        </div>
      </header>

      <dl className="ma-activity__metrics">
        <div>
          <dt>Meta mensal</dt>
          <dd>{numero(atividade.meta_mensal)}</dd>
        </div>
        <div>
          <dt>Produção mensal</dt>
          <dd>{numero(atividade.producaoMensal)}</dd>
        </div>
        <div>
          <dt>Falta cumprir</dt>
          <dd>{numero(atividade.faltaCumprir)}</dd>
        </div>
        <div>
          <dt>Cumprimento</dt>
          <dd className={percentual !== null && percentual >= 100 ? 'text-success' : undefined}>
            {percentual === null ? '—' : `${Math.round(percentual)}%`}
            {atividade.excedente > 0 ? <small>+{numero(atividade.excedente)} acima da meta</small> : null}
          </dd>
        </div>
      </dl>

      {atividade.semanas.length > 0 ? (
        <div className="ma-activity__weeks">
          {atividade.semanas.map((semana, index) => {
            const periodo = semanas.find((w) => w.numero === semana.numero);
            const key = `${atividade.id}_s${semana.numero}`;
            const situacaoSemana = status === 'sem_meta' || !((semana.meta ?? 0) > 0) ? null : situacaoAtividade({
              metaMensal: semana.meta!,
              quantidadeReferencia: atividade.quantidade_referencia,
              producaoMensal: Number(semana.producao ?? 0),
              encerrado: somenteLeitura || periodoEncerrado(periodo?.data_fim, hoje),
            });
            return (
              <section className={`ma-week${situacaoSemana ? ` is-${situacaoSemana}` : ''}`} key={semana.numero}>
                <div className="ma-week__head">
                  <strong>Semana {semana.numero}</strong>
                  {periodo ? <span>{diaMes(periodo.data_inicio)} a {diaMes(periodo.data_fim)}</span> : null}
                </div>
                <div className="ma-week__meta ma-week__goal"><span>Meta da semana</span><b>{numero(semana.meta)}</b></div>
                {somenteLeitura || resumo ? (
                  <div className="ma-week__meta"><span>Produção</span><b>{numero(semana.producao)}</b></div>
                ) : (
                  <label className="ma-week__field">
                    <span>Produção</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={draft[key] ?? semana.producao ?? ''}
                      placeholder="—"
                      aria-label={`Produção da semana ${semana.numero} · ${atividade.descricao_atividade}`}
                      onChange={(e) => onChange(atividade.id, semana.numero, normalizarProducao(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      onBlur={() => onCommit(atividade.id, semana.numero)}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      onPaste={(e) => onPaste(e, atividade.id, atividade.semanas.slice(index).map((w) => w.numero))}
                    />
                  </label>
                )}
                {situacaoSemana ? <span className="ma-week__status">{ROTULO_SITUACAO[situacaoSemana]}</span> : null}
              </section>
            );
          })}
        </div>
      ) : null}
      <div className="ma-activity__actions">
        {onAjustar ? <Button size="sm" variant="ghost" icon={Pencil} onClick={onAjustar}>Ajustar meta</Button> : null}
        <Button size="sm" variant="ghost" icon={BookOpen} onClick={() => setLegenda(true)}>Legenda da meta</Button>
      </div>
      {legenda ? <LegendaMetaModal atividade={atividade} semanas={semanas} situacao={status} onClose={() => setLegenda(false)} /> : null}
    </article>
  );
}
