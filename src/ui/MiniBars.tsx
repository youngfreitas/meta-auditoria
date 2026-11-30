import { cx } from './cx';

/** Barrinhas de um indicador. `null` = período sem lançamento. Decorativo: o valor vem em texto ao lado. */
export function MiniBars({ values, selectedIndex, max, height = 36 }: { values: Array<number | null>; selectedIndex?: number; max?: number; height?: number }) {
  const teto = Math.max(1, max ?? 0, ...values.map((v) => v ?? 0));
  return (
    <div className="ma-minibars" style={{ height }} aria-hidden="true">
      {values.map((v, i) => (
        <span key={i} className={cx(i === selectedIndex && 'is-selected', v === null && 'is-empty')}
          style={v === null ? undefined : { height: Math.max(3, (v / teto) * height) }} />
      ))}
    </div>
  );
}
