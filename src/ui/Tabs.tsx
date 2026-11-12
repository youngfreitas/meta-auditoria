import { useState, type ReactNode } from 'react';
import { cx } from './cx';

export interface TabItem { id: string; label: ReactNode; count?: number }
export interface TabsProps {
  items: TabItem[]; value?: string; defaultValue?: string; onChange?: (id: string) => void;
  variant?: 'underline' | 'pill'; className?: string;
}

/** Abas sublinhadas ou segmentado em pílula. */
export function Tabs({ items, value, defaultValue, onChange, variant = 'underline', className }: TabsProps) {
  const [inner, setInner] = useState(defaultValue ?? items[0]?.id);
  const current = value !== undefined ? value : inner;
  return (
    <div className={cx('ma-tabs', `ma-tabs--${variant}`, className)} role="tablist">
      {items.map((it) => {
        const on = it.id === current;
        return (
          <button key={it.id} type="button" role="tab" aria-selected={on} className={cx('ma-tab', on && 'is-active')}
            onClick={() => { setInner(it.id); onChange?.(it.id); }}>
            {it.label}
            {it.count != null ? <span className="ma-tab__count">{it.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
