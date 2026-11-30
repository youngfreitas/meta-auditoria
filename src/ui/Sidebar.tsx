import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronsUpDown, KeyRound, LogOut, Moon, Search, Sun, X } from 'lucide-react';
import { rotuloPerfil } from '../domain/permissoes';
import { useAuth } from '../auth/AuthContext';
import type { Contract } from '../types';
import { Avatar } from './Avatar';
import { IconButton } from './Button';
import { Icon, type IconLike } from './Icon';
import { Marca } from './Marca';
import { useDismiss } from './useDismiss';
import { cx } from './cx';

export interface SidebarItem {
  id: string;
  label: string;
  icon: IconLike;
  group?: 'Gestão';
  badge?: number;
  badgeTone?: 'warning' | 'danger';
}

export interface SidebarProps {
  items: SidebarItem[];
  value: string;
  onChange: (id: string) => void;
  /** Gaveta (telas estreitas). A partir de 1024px a barra é fixa. */
  aberto: boolean;
  onAbrir: () => void;
  onFechar: () => void;
  contracts: Contract[];
  /** Contrato escolhido pela busca. */
  onContexto: (contrato: Contract) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onChangePassword: () => void;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function Busca({ items, contracts, ir, onContexto, inputRef }: Pick<SidebarProps, 'items' | 'contracts' | 'onContexto'> & { ir: (id: string) => void; inputRef: React.RefObject<HTMLInputElement | null> }) {
  const [texto, setTexto] = useState('');
  const [cursor, setCursor] = useState(0);
  const q = semAcento(texto.trim());
  const resultados = q ? [
    ...items.map((i) => ({ chave: i.id, rotulo: i.label, tipo: 'Página', abrir: () => ir(i.id) })),
    ...contracts.map((c) => ({ chave: c.id, rotulo: c.titulo, tipo: 'Contrato', abrir: () => { onContexto(c); ir('dashboard'); } })),
  ].filter((r) => semAcento(r.rotulo).includes(q)) : [];
  const abrir = (i: number) => { resultados[i]?.abrir(); setTexto(''); inputRef.current?.blur(); };
  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : -1) + resultados.length) % Math.max(1, resultados.length));
    } else if (e.key === 'Enter') { e.preventDefault(); abrir(cursor); }
    else if (e.key === 'Escape' && texto) { e.stopPropagation(); setTexto(''); }
  };
  return (
    <div className="ma-search" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setTexto(''); }}>
      <label className="ma-search__field">
        <Icon name={Search} size={16} />
        <input ref={inputRef} type="text" role="combobox" aria-label="Ir para uma página ou contrato" aria-expanded={!!q} aria-controls="busca-resultados"
          aria-activedescendant={resultados[cursor] ? `busca-${resultados[cursor].chave}` : undefined} autoComplete="off"
          placeholder="Ir para…" value={texto} onChange={(e) => { setTexto(e.target.value); setCursor(0); }} onKeyDown={teclas} />
        <kbd aria-hidden="true">Ctrl K</kbd>
      </label>
      {q ? (
        <div className="ma-popover" id="busca-resultados" role="listbox" aria-label="Resultados">
          {resultados.length === 0 ? <p className="ma-empty">Nada encontrado.</p> : null}
          {resultados.map((r, i) => (
            <button key={r.chave} id={`busca-${r.chave}`} type="button" role="option" aria-selected={i === cursor} tabIndex={-1}
              className={cx('ma-menuitem', i === cursor && 'is-cursor')} onClick={() => abrir(i)}>
              <span className="flex-1">{r.rotulo}</span><span className="text-caption text-ink-muted">{r.tipo}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Conta({ onChangePassword }: { onChangePassword: () => void }) {
  const { user, logout } = useAuth();
  const { aberto, setAberto, ref } = useDismiss();
  if (!user) return null;
  return (
    <div className="ma-sidebar__account" ref={ref}>
      <button type="button" className="ma-sidebar__user" aria-expanded={aberto} aria-label={`Opções da conta de ${user.nome}`} onClick={() => setAberto(!aberto)}>
        <Avatar name={user.nome} size={36} />
        <span className="flex-1 min-w-0"><strong>{user.nome}</strong><small>{rotuloPerfil(user.perfil)}</small></span>
        <Icon name={ChevronsUpDown} size={16} />
      </button>
      {aberto ? (
        <div className="ma-popover">
          <p className="ma-popover__caption" style={{ textTransform: 'none', letterSpacing: 0 }}>{user.cargo} · {user.email}</p>
          <button type="button" className="ma-menuitem" onClick={() => { setAberto(false); onChangePassword(); }}><Icon name={KeyRound} size={18} /> Alterar senha</button>
          <button type="button" className="ma-menuitem" onClick={() => { setAberto(false); logout(); }}><Icon name={LogOut} size={18} /> Sair</button>
        </div>
      ) : null}
    </div>
  );
}

/** Menu lateral escuro: contexto, busca, páginas e conta. Em telas estreitas vira gaveta. */
export function Sidebar(props: SidebarProps) {
  const { items, value, onChange, aberto, onAbrir, onFechar, darkMode, onToggleDarkMode } = props;
  const nav = useRef<HTMLElement>(null);
  const busca = useRef<HTMLInputElement>(null);
  const abrirRef = useRef(onAbrir);
  abrirRef.current = onAbrir;
  const fecharRef = useRef(onFechar);
  fecharRef.current = onFechar;

  useEffect(() => {
    const atalho = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!window.matchMedia('(max-width: 1023px)').matches) { busca.current?.focus(); return; }
        abrirRef.current();
        // Depois de a gaveta ficar visível (e de o foco inicial dela acontecer).
        setTimeout(() => busca.current?.focus(), 50);
      }
    };
    document.addEventListener('keydown', atalho);
    return () => document.removeEventListener('keydown', atalho);
  }, []);

  // Gaveta aberta: foco entra, Esc fecha e o foco volta para quem abriu.
  useEffect(() => {
    if (!aberto) return;
    const antes = document.activeElement as HTMLElement | null;
    nav.current?.focus();
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current(); };
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; antes?.focus?.(); };
  }, [aberto]);

  const ir = (id: string) => { onChange(id); onFechar(); };

  return (
    <>
      {aberto ? <div className="ma-sidebar__scrim" onClick={onFechar} aria-hidden="true" /> : null}
      <nav ref={nav} tabIndex={-1} id="menu-principal" className={cx('ma-sidebar', aberto && 'is-open')} aria-label="Navegação principal">
        <div className="ma-sidebar__brand">
          <Marca />
          <IconButton className="ma-sidebar__close" icon={X} label="Fechar menu" onClick={onFechar} />
        </div>
        <Busca {...props} ir={ir} inputRef={busca} />
        <div>
          {['Rede de saúde', 'Gestão'].map((group) => (
            <div className="ma-sidebar__group" key={group}>
              <p className="ma-sidebar__caption">{group}</p>
              <ul className="ma-sidebar__list">
                {items.filter((item) => (item.group ?? 'Rede de saúde') === group).map((it) => (
                  <li key={it.id}>
                    <button type="button" className={cx('ma-sidebar__item', it.id === value && 'is-active')}
                      aria-current={it.id === value ? 'page' : undefined} onClick={() => ir(it.id)}>
                      <Icon name={it.icon} size={18} strokeWidth={2} />
                      <span className="ma-sidebar__label">{it.label}</span>
                      {it.badge ? (
                        <span className={cx('ma-count', it.badgeTone === 'danger' && 'is-danger')} aria-label={`${it.badge} pendência(s)`}>
                          {it.badge > 99 ? '99+' : it.badge}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="ma-sidebar__foot">
          <div className="ma-sidebar__conta">
            <Conta onChangePassword={props.onChangePassword} />
            <IconButton icon={darkMode ? Sun : Moon} label={darkMode ? 'Ativar tema claro' : 'Ativar tema escuro'} onClick={onToggleDarkMode} />
          </div>
        </div>
      </nav>
    </>
  );
}
