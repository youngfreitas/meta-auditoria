import { Children, Fragment, cloneElement, isValidElement, type HTMLAttributes, type ReactNode, type TdHTMLAttributes, type ThHTMLAttributes } from 'react';
import { cx } from './cx';

type CellProps = { children?: ReactNode; colSpan?: number; 'data-column'?: string };

function texto(node: ReactNode): string {
  return Children.toArray(node).map((part) =>
    isValidElement<CellProps>(part) ? texto(part.props.children) : String(part)
  ).join(' ').trim();
}

function rotularLinhas(rows: ReactNode, columns: string[]): ReactNode {
  return Children.map(rows, (row) => {
    if (!isValidElement<CellProps>(row)) return row;
    if (row.type === Fragment) return cloneElement(row, {}, rotularLinhas(row.props.children, columns));
    if (row.type !== 'tr') return row;
    let index = 0;
    return cloneElement(row, {}, Children.map(row.props.children, (cell) => {
      if (!isValidElement<CellProps>(cell)) return cell;
      const span = cell.props.colSpan ?? 1;
      const label = span === 1 ? columns[index] : undefined;
      index += span;
      return label ? cloneElement(cell, { 'data-column': label }) : cell;
    }));
  });
}

/** Em espaços estreitos, cada linha mostra seus campos com o respectivo rótulo. */
export function Table({ className, children, ...rest }: HTMLAttributes<HTMLTableElement>) {
  const head = Children.toArray(children).find((node) => isValidElement<CellProps>(node) && node.type === 'thead');
  const row = isValidElement<CellProps>(head) ? Children.toArray(head.props.children)[0] : undefined;
  const columns = isValidElement<CellProps>(row) ? Children.toArray(row.props.children).map(texto) : [];
  return (
    <div className="ma-table__wrap">
      <table role="table" {...rest} className={cx('ma-table', className)}>
        {Children.map(children, (part) => isValidElement<CellProps>(part) && part.type === 'tbody'
          ? cloneElement(part, {}, rotularLinhas(part.props.children, columns))
          : part)}
      </table>
    </div>
  );
}

export function Th({ numeric, className, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return <th {...rest} className={cx(numeric && 'is-numeric', className)} />;
}

export function Td({ numeric, className, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { numeric?: boolean }) {
  return <td {...rest} className={cx(numeric && 'is-numeric', className)} />;
}
