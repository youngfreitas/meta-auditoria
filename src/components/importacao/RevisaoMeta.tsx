import { ROTULO_MODO, ROTULO_STATUS, updatesDaMeta, valorFinal, type MetaRevisao, type Modo, type Periodo } from '../../domain/importacaoRevisao';
import { Badge } from '../../ui/Badge';
import { Select } from '../../ui/Input';

interface Props {
  meta: MetaRevisao; periodos: Periodo[]; modo: Modo; aprovada: boolean;
  onModo: (modo: Modo) => void; onAprovar: (aprovada: boolean) => void;
}

const diaMes = (d: string) => d.split('-').slice(1).reverse().join('/');
const tom = { nova: 'success', igual: 'neutral', divergente: 'warning' } as const;
const rotuloNivel = { critico: 'Crítico', atencao: 'Atenção', info: 'Info' } as const;

/** Uma meta na revisão: lançado × arquivo × como ficará, semana a semana. */
export function RevisaoMeta({ meta, periodos, modo, aprovada, onModo, onAprovar }: Props) {
  const mudancas = updatesDaMeta(meta, modo).length;
  const totalFinal = meta.semanas.reduce((t, s) => t + (valorFinal(s, modo) ?? 0), 0);
  const v = (n: number | undefined) => n ?? '—';
  const critica = meta.apontamentos.some((a) => a.nivel === 'critico');

  return (
    <article className={`ma-imp-meta ${aprovada ? 'is-aprovada' : critica ? 'is-critico' : ''}`}>
      <header className="ma-imp-meta__head">
        <div>
          <h4>{meta.profissional}</h4>
          <p>{meta.atividade} · {meta.unidade} · Meta mensal {meta.metaMensal > 0 ? meta.metaMensal : '—'}</p>
        </div>
        <Badge tone={tom[meta.status]} icon={false}>{ROTULO_STATUS[meta.status]}</Badge>
      </header>

      {meta.apontamentos.length ? (
        <ul className="ma-imp-avisos">
          {meta.apontamentos.map((a) => <li key={a.codigo} className={`is-${a.nivel}`}><b>{rotuloNivel[a.nivel]}:</b> {a.texto}</li>)}
        </ul>
      ) : null}

      <div className="ma-imp-grade">
        <table>
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Valor</span></th>
              {meta.semanas.map((s) => {
                const p = periodos.find((x) => x.numero === s.semana);
                return <th scope="col" key={s.semana}>S{s.semana}{p ? <small>{diaMes(p.data_inicio)}–{diaMes(p.data_fim)}</small> : null}</th>;
              })}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr><th scope="row">Lançado</th>{meta.semanas.map((s) => <td key={s.semana}>{v(s.atual)}</td>)}<td>{meta.totalAtual}</td></tr>
            <tr><th scope="row">Arquivo</th>{meta.semanas.map((s) => <td key={s.semana} className={s.arquivo !== undefined && s.atual !== undefined && s.atual !== s.arquivo ? 'is-diferente' : undefined}>{v(s.arquivo)}</td>)}<td>{meta.totalArquivo}</td></tr>
            <tr className="ma-imp-grade__final"><th scope="row">Ficará</th>{meta.semanas.map((s) => { const f = valorFinal(s, modo); return <td key={s.semana} className={f !== s.atual ? 'is-muda' : undefined}>{v(f)}</td>; })}<td>{totalFinal}</td></tr>
          </tbody>
        </table>
      </div>

      <footer className="ma-imp-meta__foot">
        <Select label="O que fazer" value={modo} onChange={(e) => onModo(e.target.value as Modo)}>
          {Object.entries(ROTULO_MODO).map(([id, r]) => <option key={id} value={id}>{r}</option>)}
        </Select>
        <span className="text-caption text-ink-muted">{mudancas ? `${mudancas} semana(s) mudam` : 'Nada muda nesta meta'}{meta.linhas.length ? ` · linha(s) ${meta.linhas.join(', ')} do arquivo` : ''}</span>
        <label className="ma-imp-check"><input type="checkbox" checked={aprovada} onChange={(e) => onAprovar(e.target.checked)} /> Conferi e aprovo</label>
      </footer>
    </article>
  );
}
