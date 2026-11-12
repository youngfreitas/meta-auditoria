import { useState } from 'react';
import { Icon, type IconLike } from './Icon';
import { cx } from './cx';

export interface NavDockItem { id: string; icon: IconLike; label: string }
export interface NavDockProps {
  items: NavDockItem[]; value?: string; defaultValue?: string; onChange?: (id: string) => void;
  'aria-label'?: string; className?: string;
}

/** Navegação principal em pílula escura. */
export function NavDock({ items, value, defaultValue, onChange, className, ...rest }: NavDockProps) {
  const [inner, setInner] = useState(defaultValue ?? items[0]?.id);
  const current = value !== undefined ? value : inner;
  return (
    <nav className={cx('ma-dock', className)} aria-label={rest['aria-label'] || 'Navegação principal'}>
      {items.map((it) => {
        const on = it.id === current;
        return (
          <button key={it.id} type="button" className={cx('ma-dock__item', on && 'is-active')} aria-label={it.label} title={it.label}
            aria-current={on ? 'page' : undefined} onClick={() => { setInner(it.id); onChange?.(it.id); }}>
            <Icon name={it.icon} size={20} />
          </button>
        );
      })}
    </nav>
  );
}
