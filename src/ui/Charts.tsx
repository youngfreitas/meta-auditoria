import { useState, type MouseEvent } from 'react';
import { cx } from './cx';

export interface ChartSeries { key: string; name: string }
export interface ChartProps {
  data: Array<{ label: string; [key: string]: string | number }>;
  /** Até 2: a 1ª em chart-strong, a 2ª em chart-soft. */
  series: ChartSeries[];
  label?: string; height?: number; width?: number;
  formatValue?: (v: number) => string; formatTick?: (v: number) => string;
}

const fmt = (n: number) => Number(n).toLocaleString('pt-BR');

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / p;
  const n = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return n * p;
}

function maxOf(data: ChartProps['data'], series: ChartSeries[]) {
  return niceMax(Math.max(0, ...data.map((d) => Math.max(0, ...series.map((s) => Number(d[s.key]) || 0)))));
}

function Legend({ series, kind = 'dot' }: { series: ChartSeries[]; kind?: 'dot' | 'line' }) {
  return (
    <div className="ma-legend">
      {series.map((s, i) => (
        <span key={s.key} className="ma-legend__item">
          <span className={`ma-legend__key ma-legend__key--${kind} ma-c${i}`} />{s.name}
        </span>
      ))}
    </div>
  );
}

function Tooltip({ x, title, rows }: { x: string; title: string; rows: Array<{ i: number; name: string; value: string }> }) {
  return (
    <div className="ma-tip" style={{ left: x, top: 0 }}>
      <div className="ma-tip__title">{title}</div>
      {rows.map((r, i) => (
        <div key={i} className="ma-tip__row">
          <span className={`ma-legend__key ma-legend__key--dot ma-c${r.i}`} /><span>{r.name}</span><b>{r.value}</b>
        </div>
      ))}
    </div>
  );
}

function barPath(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Colunas agrupadas com legenda e dica. */
export function BarChart({ data, series, label, height = 220, width = 590, formatValue, formatTick }: ChartProps) {
  const [hi, setHi] = useState(-1);
  const padL = 36, padB = 28, padT = 8;
  const max = maxOf(data, series);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const plotW = width - padL, plotH = height - padB - padT, band = plotW / Math.max(1, data.length);
  const bw = Math.min(14, (band * 0.6 - 2 * (series.length - 1)) / series.length);
  const groupW = bw * series.length + 2 * (series.length - 1);
  const yOf = (v: number) => padT + plotH - (v / max) * plotH;
  return (
    <div className="ma-chart">
      {series.length > 1 ? <Legend series={series} /> : null}
      <div className="ma-chart__plot">
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={label || 'Gráfico de colunas'} onMouseLeave={() => setHi(-1)}>
          {ticks.map((t, i) => (
            <g key={i}>
              <line className="ma-grid" x1={padL} x2={width} y1={yOf(t)} y2={yOf(t)} />
              <text className="ma-axis" x={padL - 8} y={yOf(t) + 4} textAnchor="end">{formatTick ? formatTick(t) : fmt(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const gx = padL + band * i + (band - groupW) / 2;
            return (
              <g key={i} className={cx('ma-bargroup', hi >= 0 && hi !== i && 'is-dim')}>
                <rect className="ma-hit" x={padL + band * i} y={padT} width={band} height={plotH} onMouseEnter={() => setHi(i)} />
                {series.map((s, j) => {
                  const y = yOf(Number(d[s.key]) || 0);
                  return <path key={s.key} className={`ma-bar ma-c${j}`} d={barPath(gx + j * (bw + 2), y, bw, padT + plotH - y, 4)} />;
                })}
                <text className="ma-axis" x={padL + band * i + band / 2} y={height - 8} textAnchor="middle">{d.label}</text>
              </g>
            );
          })}
        </svg>
        {hi >= 0 ? (
          <Tooltip x={`${((padL + band * hi + band / 2) / width) * 100}%`} title={data[hi].label}
            rows={series.map((s, j) => ({ i: j, name: s.name, value: (formatValue || fmt)(Number(data[hi][s.key]) || 0) }))} />
        ) : null}
      </div>
    </div>
  );
}

function smooth(pts: Array<[number, number]>) {
  if (!pts.length) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += `C${p1[0] + (p2[0] - p0[0]) / 6},${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6},${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]},${p2[1]}`;
  }
  return d;
}

/** Linhas suaves com área, linha-guia e dica. */
export function LineChart({ data, series, label, height = 240, width = 670, formatValue, formatTick }: ChartProps) {
  const [hi, setHi] = useState(-1);
  const padL = 36, padR = 12, padB = 28, padT = 12;
  const max = maxOf(data, series);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const plotW = width - padL - padR, plotH = height - padB - padT;
  const xOf = (i: number) => padL + (data.length < 2 ? plotW / 2 : (plotW * i) / (data.length - 1));
  const yOf = (v: number) => padT + plotH - (v / max) * plotH;
  const move = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * width;
    const i = Math.round(((x - padL) / plotW) * (data.length - 1));
    setHi(Math.max(0, Math.min(data.length - 1, i)));
  };
  return (
    <div className="ma-chart">
      {series.length > 1 ? <Legend series={series} kind="line" /> : null}
      <div className="ma-chart__plot">
        <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={label || 'Gráfico de linhas'} onMouseMove={move} onMouseLeave={() => setHi(-1)}>
          {ticks.map((t, i) => (
            <g key={i}>
              <line className="ma-grid" x1={padL} x2={width - padR} y1={yOf(t)} y2={yOf(t)} />
              <text className="ma-axis" x={padL - 8} y={yOf(t) + 4} textAnchor="end">{formatTick ? formatTick(t) : fmt(t)}</text>
            </g>
          ))}
          {data.map((d, i) => <text key={`x${i}`} className="ma-axis" x={xOf(i)} y={height - 8} textAnchor="middle">{d.label}</text>)}
          {series.map((s, j) => {
            const pts = data.map((d, i) => [xOf(i), yOf(Number(d[s.key]) || 0)] as [number, number]);
            const line = smooth(pts);
            return (
              <g key={s.key}>
                {j === 0 && pts.length ? <path className="ma-area" d={`${line}L${pts[pts.length - 1][0]},${padT + plotH}L${pts[0][0]},${padT + plotH}Z`} /> : null}
                <path className={`ma-line ma-c${j}`} d={line} />
              </g>
            );
          })}
          {hi >= 0 ? <line className="ma-cross" x1={xOf(hi)} x2={xOf(hi)} y1={padT} y2={padT + plotH} /> : null}
          {hi >= 0 ? series.map((s, j) => <circle key={`d${j}`} className={`ma-dot ma-c${j}`} cx={xOf(hi)} cy={yOf(Number(data[hi][s.key]) || 0)} r={5} />) : null}
        </svg>
        {hi >= 0 ? (
          <Tooltip x={`${(xOf(hi) / width) * 100}%`} title={data[hi].label}
            rows={series.map((s, j) => ({ i: j, name: s.name, value: (formatValue || fmt)(Number(data[hi][s.key]) || 0) }))} />
        ) : null}
      </div>
    </div>
  );
}
