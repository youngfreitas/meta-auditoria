import { cx } from './cx';

/** Tendência compacta. Trechos sem lançamento ficam como lacuna. */
export function Sparkline({ values, label, width = 88, height = 28 }: { values: Array<number | null>; label: string; width?: number; height?: number }) {
  const validos = values.filter((v): v is number => v !== null);
  if (validos.length < 2) return <span className="text-caption text-ink-muted">—</span>;
  const min = Math.min(...validos), amp = Math.max(...validos) - min || 1;
  const x = (i: number) => 3 + (i / (values.length - 1)) * (width - 6);
  const y = (v: number) => height - 4 - ((v - min) / amp) * (height - 8);
  let d = '', aberto = false;
  values.forEach((v, i) => {
    if (v === null) { aberto = false; return; }
    d += `${aberto ? 'L' : 'M'}${x(i)},${y(v)}`; aberto = true;
  });
  // Ponto em cada período com dado: continua legível quando há lacunas entre eles.
  const ultimo = values.reduce<number>((u, v, i) => (v === null ? u : i), 0);
  const caiu = validos[validos.length - 1] < validos[validos.length - 2];
  return (
    <svg className={cx('ma-spark', caiu && 'is-down')} viewBox={`0 0 ${width} ${height}`} width={width} height={height} style={{ maxWidth: '100%' }} role="img" aria-label={`${label}: ${caiu ? 'em queda' : 'estável ou em alta'}`}>
      {/* Pontilhado liga os períodos com dado sem afirmar valores nas lacunas. */}
      <path className="ma-spark__gap" d={values.reduce<string>((p, v, i) => (v === null ? p : `${p}${p ? 'L' : 'M'}${x(i)},${y(v)}`), '')} />
      <path d={d} />
      {values.map((v, i) => (v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={i === ultimo ? 3 : 2} />))}
    </svg>
  );
}
