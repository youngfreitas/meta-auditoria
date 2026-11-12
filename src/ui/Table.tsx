import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cx } from './cx';

/** Tabela sobre `surface` sólido; use `numeric` nas células de número (tabular, alinhado à direita). */
export function Table({ className, children, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="ma-table__wrap">
      <table {...rest} className={cx('ma-table', className)}>{children}</table>
    </div>
  );
}

export function Th({ numeric, className, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return <th {...rest} className={cx(numeric && 'is-numeric', className)} />;
}

export function Td({ numeric, className, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return <td {...rest} className={cx(numeric && 'is-numeric', className)} />;
}
