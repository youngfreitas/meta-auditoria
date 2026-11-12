import type { ReactNode } from 'react';
import { cx } from './cx';

export interface ProgressProps {
  value: number; caption?: ReactNode; tone?: 'brand' | 'warning' | 'danger'; size?: 'sm' | 'md';
  showValue?: boolean; label?: string; className?: string;
}

/** Medidor 0–100. */
export function Progress({ value, caption, tone = 'brand', size = 'md', showValue = true, label, className }: ProgressProps) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={cx('ma-progress', `ma-progress--${size}`, `ma-progress--${tone}`, className)}>
      {showValue || caption ? (
        <div className="ma-progress__top">
          {caption ? <span>{caption}</span> : <span />}
          {showValue ? <span className="ma-progress__val">{Math.round(v)}%</span> : null}
        </div>
      ) : null}
      <div className="ma-progress__track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={label || (typeof caption === 'string' ? caption : undefined)}>
        <div className="ma-progress__fill" style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}
