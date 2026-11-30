import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { layoutBarras, type PontoBarra } from '../domain/chartGeometry';
import { ValuePill } from './ValuePill';
import { cx } from './cx';

export interface BarChartProps {
  /** `value: null` = sem lançamento: a coluna fica vazia, nunca zerada. */
  data: PontoBarra[];
  /** Nome do gráfico para leitor de tela. */
  label: string;
  /** Frase que resume o que o gráfico mostra. */
  summary?: string;
  height?: number;
  /** Linha pontilhada de meta. */
  target?: number;
  selectedIndex?: number;
  onSelect?: (index: number) => void;
  /** Barra sob o ponteiro/teclado (null ao sair). */
  onPreview?: (index: number | null) => void;
  formatValue?: (v: number) => string;
}

const fmt = (n: number) => Number(n).toLocaleString('pt-BR');

function useLargura() {
  const ref = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setLargura(Math.floor(e.contentRect.width)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, largura] as const;
}

function caminho(x: number, y: number, w: number, h: number) {
  if (h <= 0) return '';
  const r = Math.min(6, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Barras desenhadas na largura real, com meta, barra destacada e balão de valor. */
export function BarChart({ data, label, summary, height = 240, target, selectedIndex = -1, onSelect, onPreview, formatValue = fmt }: BarChartProps) {
  const [ref, width] = useLargura();
  const [previa, setPrevia] = useState<number | null>(null);
  const ativo = previa ?? selectedIndex;
  const l = width ? layoutBarras({ data, width, height, meta: target, selecionado: ativo }) : null;
  const texto = (i: number) => `${data[i].label}: ${data[i].value === null ? 'sem lançamento' : formatValue(data[i].value as number)}`;
  const prever = (i: number | null) => { setPrevia(i); onPreview?.(i); };
  const teclas = (e: KeyboardEvent) => {
    const de = ativo < 0 ? data.length - 1 : ativo;
    const para = e.key === 'ArrowLeft' ? de - 1 : e.key === 'ArrowRight' ? de + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : null;
    if (para !== null) { e.preventDefault(); prever(Math.max(0, Math.min(data.length - 1, para))); }
    else if ((e.key === 'Enter' || e.key === ' ') && ativo >= 0) { e.preventDefault(); onSelect?.(ativo); }
    else if (e.key === 'Escape') prever(null);
  };
  const barra = l && ativo >= 0 ? l.barras[ativo] : undefined;
  return (
    <div>
      {summary ? <p className="sr-only">{summary}</p> : null}
      <div ref={ref} className="ma-chart" style={{ height }} tabIndex={0} role="group" aria-roledescription="gráfico interativo"
        aria-label={`${label}. Use as setas para percorrer e Enter para selecionar.`}
        onKeyDown={teclas} onBlur={() => prever(null)} onMouseLeave={() => prever(null)}>
        {l ? (
          <svg width={width} height={height} aria-hidden="true">
            {l.grade.map((g) => (
              <g key={g.valor}>
                <line className="ma-chart__grid" x1={l.plot.x} x2={width} y1={g.y} y2={g.y} />
                <text className="ma-chart__axis" x={0} y={g.y + 4}>{formatValue(g.valor)}</text>
              </g>
            ))}
            {l.barras.map((b) => b.vazia
              ? <rect key={b.index} className="ma-chart__empty" x={b.x} y={l.plot.y + l.plot.h - 14} width={b.w} height={14} rx={4} />
              : <path key={b.index} className={cx('ma-chart__bar', ativo >= 0 && b.index !== ativo && 'is-dim', b.index === ativo && 'is-selected')} d={caminho(b.x, b.y, b.w, b.h)} />)}
            {l.metaY !== null ? (
              <g>
                <line className="ma-chart__target" x1={l.plot.x} x2={width} y1={l.metaY} y2={l.metaY} />
                <text className="ma-chart__targetlabel" x={width} y={l.metaY - 6} textAnchor="end">Meta {formatValue(target as number)}</text>
              </g>
            ) : null}
            {l.rotulos.map((r) => (
              <text key={r.index} className={cx('ma-chart__axis', r.index === ativo && 'is-selected')} x={r.x} y={height - 6} textAnchor="middle">{r.text}</text>
            ))}
            {l.barras.map((b) => (
              <rect key={`h${b.index}`} className="ma-chart__hit" x={b.hitX} y={0} width={b.hitW} height={height}
                onMouseEnter={() => prever(b.index)} onClick={() => onSelect?.(b.index)} />
            ))}
          </svg>
        ) : null}
        {barra ? (
          <div className="ma-chart__balloon" style={{ left: Math.max(48, Math.min(width - 48, barra.centro)), top: Math.max(42, barra.y - 6) }}>
            <ValuePill value={barra.vazia ? '—' : formatValue(data[ativo].value as number)} caption={data[ativo].label} />
          </div>
        ) : null}
        <span className="sr-only" aria-live="polite">{previa !== null ? texto(previa) : ''}</span>
      </div>
      {/* Tabelas ignoram width: 1px; o recorte precisa ficar num contêiner. */}
      <div className="sr-only">
      <table>
        <caption>{label}</caption>
        <thead><tr><th scope="col">Período</th><th scope="col">Valor</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td>{d.value === null ? 'sem lançamento' : formatValue(d.value)}</td></tr>)}</tbody>
      </table>
      </div>
    </div>
  );
}
