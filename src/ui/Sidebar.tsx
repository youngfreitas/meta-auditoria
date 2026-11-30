import { useEffect } from 'react';
import { Icon, type IconLike } from './Icon';
import { cx } from './cx';

export interface SidebarItem {
  id: string;
  label: string;
  icon: IconLike;
  badge?: number;
  badgeTone?: 'warning' | 'danger';
}

export interface SidebarProps {
  items: SidebarItem[];
  value: string;
  onChange: (id: string) => void;
  /** Gaveta (celular): aberta/fechada. Em telas largas a barra é sempre fixa. */
  aberto: boolean;
  onFechar: () => void;
}

/** Menu lateral fixo, sem grupos. No celular vira gaveta aberta pelo botão do cabeçalho. */
export function Sidebar({ items, value, onChange, aberto, onFechar }: SidebarProps) {
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [aberto, onFechar]);

  return (
    <>
      {aberto ? <div className="ma-sidebar__scrim" onClick={onFechar} aria-hidden="true" /> : null}
      <nav className={cx('ma-sidebar', aberto && 'is-open')} aria-label="Navegação principal">
        <ul className="ma-sidebar__list">
          {items.map((it) => (
            <li key={it.id}>
              <button type="button" className={cx('ma-sidebar__item', it.id === value && 'is-active')}
                aria-current={it.id === value ? 'page' : undefined}
                onClick={() => { onChange(it.id); onFechar(); }}>
                <Icon name={it.icon} size={20} />
                <span className="ma-sidebar__label">{it.label}</span>
                {it.badge ? (
                  <span className={cx('ma-nav__badge', it.badgeTone === 'danger' && 'is-danger')} aria-label={`${it.badge} pendência(s)`}>
                    {it.badge > 99 ? '99+' : it.badge}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
