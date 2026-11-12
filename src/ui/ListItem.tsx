import type { ReactNode } from 'react';
import { Progress } from './Progress';
import { cx } from './cx';

export interface ListItemProps {
  title: ReactNode; subtitle?: ReactNode; index?: ReactNode; leading?: ReactNode; progress?: number;
  meta?: ReactNode; trailing?: ReactNode; selected?: boolean; onClick?: () => void; className?: string;
}

/** Linha de lista para processos, achados, documentos e pessoas. */
export function ListItem({ title, subtitle, index, leading, progress, meta, trailing, selected, onClick, className }: ListItemProps) {
  const body = (
    <>
      {index != null ? <span className="ma-li__index">{index}</span> : null}
      {leading ? <span className="ma-li__lead">{leading}</span> : null}
      <span className="ma-li__body">
        <span className="ma-li__title">{title}</span>
        {subtitle ? <span className="ma-li__sub">{subtitle}</span> : null}
        {progress != null ? <Progress value={progress} size="sm" showValue={false} label={typeof title === 'string' ? title : undefined} /> : null}
      </span>
      {meta ? <span className="ma-li__meta">{meta}</span> : null}
      {trailing ? <span className="ma-li__trail">{trailing}</span> : null}
    </>
  );
  const cls = cx('ma-li', selected && 'is-selected', className);
  return onClick ? <button type="button" className={cls} onClick={onClick}>{body}</button> : <div className={cls}>{body}</div>;
}
