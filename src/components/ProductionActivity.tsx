import type { ClipboardEvent } from 'react';
import { Pencil } from 'lucide-react';
import { situacaoAtividade, ROTULO_SITUACAO, type SituacaoAtividade } from '../domain/situacao';
import type { AtividadeCalculada } from '../types';
import { Badge, Button, MiniBars } from '../ui';

const tone: Record<SituacaoAtividade, 'success' | 'danger' | 'warning' | 'neutral'> = {
  atingida: 'success',
  nao_atingida: 'danger',
  em_andamento: 'warning',
  sem_lancamento: 'neutral',
  sem_meta: 'neutral',
};

interface Props {
  atividade: AtividadeCalculada;
  semanas: { numero: number; data_inicio: string; data_fim: string }[];
  draft: Record<string, string>;
  somenteLeitura: boolean;
  onChange: (id: string, semana: number, value: string) => void;
  onPaste: (event: ClipboardEvent<HTMLInputElement>, id: string, semanas: number[]) => void;
  onAjustar?: () => void;
}

const diaMes = (data: string) => data.split('-').slice(1).reverse().join('/');
const numero = (n: number | null | undefined) => n == null ? '—' : n.toLocaleString('pt-BR');

export function ProductionActivity({ atividade, semanas, draft, somenteLeitura, onChange, onPaste, onAjustar }: Props) {
  const resumo = atividade.is_total_resumo === 1;
  const status = situacaoAtividade({
    metaMensal: atividade.meta_mensal,
    quantidadeReferencia: atividade.quantidade_referencia,
    producoes: atividade.semanas.map((w) => w.producao),
    producaoMensal: atividade.producaoMensal,
  });
  const percentual = atividade.cumprimentoPercentual;

  return (
    <article className="ma-activity">
      <header className="ma-activity__head">
        <div>
          <h6>{atividade.descricao_atividade}</h6>
          <p>Referência {numero(atividade.quantidade_referencia)} · <span className="capitalize">{atividade.periodicidade}</span></p>
        </div>
        <div className="ma-activity__tags">
          {atividade.semanas.length > 0 ? (
            <span className="ma-activity__pulse" title="Pulso semanal da produção">
              <MiniBars height={24} values={atividade.semanas.map((w) => w.producao ?? null)} max={Math.max(0, ...atividade.semanas.map((w) => w.meta ?? 0))} />
            </span>
          ) : null}
          {atividade.meta_avulsa_id ? <Badge tone="warning" icon={false}>Fora do contrato</Badge> : null}
          {resumo ? <Badge icon={false}>Resumo</Badge> : null}
          <Badge tone={tone[status]} icon={status === 'atingida' || status === 'nao_atingida' ? undefined : false}>{ROTULO_SITUACAO[status]}</Badge>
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
            return (
              <section className="ma-week" key={semana.numero}>
                <div className="ma-week__head">
                  <strong>Semana {semana.numero}</strong>
                  {periodo ? <span>{diaMes(periodo.data_inicio)} a {diaMes(periodo.data_fim)}</span> : null}
                </div>
                <div className="ma-week__meta"><span>Meta</span><b>{numero(semana.meta)}</b></div>
                {somenteLeitura || resumo ? (
                  <div className="ma-week__meta"><span>Produção</span><b>{numero(semana.producao)}</b></div>
                ) : (
                  <label className="ma-week__field">
                    <span>Produção</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      step="1"
                      value={draft[key] ?? semana.producao ?? ''}
                      placeholder="—"
                      aria-label={`Produção da semana ${semana.numero} · ${atividade.descricao_atividade}`}
                      onChange={(e) => onChange(atividade.id, semana.numero, e.target.value)}
                      onPaste={(e) => onPaste(e, atividade.id, atividade.semanas.slice(index).map((w) => w.numero))}
                    />
                  </label>
                )}
              </section>
            );
          })}
        </div>
      ) : null}
      {onAjustar ? <Button className="ma-activity__adjust" size="sm" variant="ghost" icon={Pencil} onClick={onAjustar}>Ajustar meta</Button> : null}
    </article>
  );
}
