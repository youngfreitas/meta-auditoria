import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Icon, type IconLike } from './Icon';
import { cx } from './cx';

export interface NavMenuItem {
  id: string;
  label: string;
  icon: IconLike;
  /** Cabeçalho exibido acima deste item dentro do menu (ex.: "Cadastros"). */
  section?: string;
  badge?: number;
  badgeTone?: 'warning' | 'danger';
}
export interface NavMenuGroup { id: string; label: string; icon: IconLike; items: NavMenuItem[] }
export interface NavMenuProps {
  groups: NavMenuGroup[];
  /** id do item ativo (único entre todos os grupos). */
  value: string;
  onChange: (itemId: string) => void;
  'aria-label'?: string;
  /** Conteúdo extra no fim do painel mobile (ex.: seletor de competência). */
  mobileExtra?: ReactNode;
}

const Badge = ({ n, tone }: { n?: number; tone?: 'warning' | 'danger' }) =>
  n ? <span className={cx('ma-nav__badge', tone === 'danger' && 'is-danger')} aria-label={`${n} pendência(s)`}>{n > 99 ? '99+' : n}</span> : null;

/** Barra de navegação com grupos em menus suspensos; vira painel com hambúrguer em telas estreitas. */
export function NavMenu({ groups, value, onChange, mobileExtra, ...rest }: NavMenuProps) {
  const [aberto, setAberto] = useState<string | null>(null);
  const [mobile, setMobile] = useState(false);
  const raiz = useRef<HTMLElement>(null);
  const base = useId();

  useEffect(() => {
    if (!aberto && !mobile) return;
    const fora = (e: MouseEvent) => { if (!raiz.current?.contains(e.target as Node)) { setAberto(null); setMobile(false); } };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const g = aberto;
      setAberto(null); setMobile(false);
      if (g) raiz.current?.querySelector<HTMLElement>(`[data-trigger="${g}"]`)?.focus();
    };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto, mobile]);

  const escolher = (id: string) => { setAberto(null); setMobile(false); onChange(id); };
  const focarItem = (g: string, idx: number | 'last') => {
    requestAnimationFrame(() => {
      const itens = raiz.current?.querySelectorAll<HTMLElement>(`[data-menu="${g}"] [role="menuitem"]`);
      if (!itens?.length) return;
      itens[idx === 'last' ? itens.length - 1 : Math.min(idx, itens.length - 1)].focus();
    });
  };

  const noGatilho = (e: KeyboardEvent<HTMLButtonElement>, i: number, g: NavMenuGroup) => {
    const triggers = raiz.current?.querySelectorAll<HTMLElement>('[data-trigger]');
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAberto(g.id); focarItem(g.id, 0); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAberto(g.id); focarItem(g.id, 'last'); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prox = triggers?.[(i + (e.key === 'ArrowRight' ? 1 : -1) + groups.length) % groups.length];
      prox?.focus();
      if (aberto) setAberto(prox?.dataset.trigger ?? null);
    }
  };

  const noItem = (e: KeyboardEvent<HTMLButtonElement>, g: NavMenuGroup) => {
    const itens = Array.from(raiz.current?.querySelectorAll<HTMLElement>(`[data-menu="${g.id}"] [role="menuitem"]`) ?? []);
    const i = itens.indexOf(e.currentTarget);
    if (e.key === 'ArrowDown') { e.preventDefault(); itens[(i + 1) % itens.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); itens[(i - 1 + itens.length) % itens.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); itens[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); itens[itens.length - 1].focus(); }
    else if (e.key === 'Tab') setAberto(null);
  };

  const lista = (g: NavMenuGroup, id?: string) => g.items.map((it) => (
    <div key={it.id} role="none">
      {it.section ? <div className="ma-nav__section" role="presentation">{it.section}</div> : null}
      <button type="button" role="menuitem" className={cx('ma-menuitem ma-nav__item', it.id === value && 'is-active')} aria-current={it.id === value ? 'page' : undefined}
        tabIndex={id ? -1 : undefined} onKeyDown={id ? (e) => noItem(e, g) : undefined} onClick={() => escolher(it.id)}>
        <Icon name={it.icon} size={18} />
        <span className="flex-1">{it.label}</span>
        <Badge n={it.badge} tone={it.badgeTone} />
      </button>
    </div>
  ));

  return (
    <nav ref={raiz} className="ma-nav" aria-label={rest['aria-label'] || 'Navegação principal'}>
      <button type="button" className="ma-nav__burger" aria-expanded={mobile} aria-controls={`${base}-painel`} aria-label="Menu principal"
        onClick={() => { setMobile((m) => !m); setAberto(null); }}>
        <Icon name={mobile ? 'x' : 'sliders-horizontal'} size={20} />
        <span>Menu</span>
        {groups.some((g) => g.items.some((i) => i.badge)) ? <span className="ma-nav__dot" aria-hidden /> : null}
      </button>

      <ul className="ma-nav__bar">
        {groups.map((g, i) => {
          const ativo = g.items.find((it) => it.id === value);
          const total = g.items.reduce((s, it) => s + (it.badge || 0), 0);
          const perigo = g.items.some((it) => it.badge && it.badgeTone === 'danger');
          const open = aberto === g.id;
          return (
            <li key={g.id} className="ma-nav__group">
              <button type="button" data-trigger={g.id} className={cx('ma-nav__trigger', ativo && 'is-active', open && 'is-open')}
                aria-haspopup="menu" aria-expanded={open} aria-controls={`${base}-${g.id}`}
                onClick={() => setAberto(open ? null : g.id)} onKeyDown={(e) => noGatilho(e, i, g)}>
                <Icon name={g.icon} size={18} />
                <span>{g.label}</span>
                {ativo ? <span className="ma-nav__current">· {ativo.label}</span> : null}
                <Badge n={total} tone={perigo ? 'danger' : 'warning'} />
                <Icon name="chevron-down" size={16} className="ma-nav__chev" />
              </button>
              {open ? (
                <div id={`${base}-${g.id}`} data-menu={g.id} role="menu" aria-label={g.label} className="ma-popover ma-nav__menu">
                  {lista(g, g.id)}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {mobile ? (
        <div id={`${base}-painel`} className="ma-nav__panel" role="group" aria-label="Menu principal">
          {groups.map((g) => (
            <div key={g.id} className="ma-nav__panelgroup">
              <div className="ma-nav__panelhead"><Icon name={g.icon} size={16} />{g.label}</div>
              {lista(g)}
            </div>
          ))}
          {mobileExtra ? <div className="ma-nav__panelextra">{mobileExtra}</div> : null}
        </div>
      ) : null}
    </nav>
  );
}
