import { useEffect, useRef, useState } from 'react';
import { LogOut, Moon, KeyRound, Sun, Menu } from 'lucide-react';
import { rotuloPerfil } from '../domain/permissoes';
import { useAuth } from '../auth/AuthContext';
import { Avatar, Badge, IconButton } from '../ui';
import { Icon } from '../ui';

interface HeaderProps {
  onChangePassword: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  /** Abre a gaveta do menu lateral (celular). */
  onAbrirMenu: () => void;
}

export function Header({ onChangePassword, darkMode, onToggleDarkMode, onAbrirMenu }: HeaderProps) {
  const { user, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [menu]);

  return (
    <header className="sticky top-0 z-40 bg-surface-glass backdrop-blur-md border-b border-line" style={{ WebkitBackdropFilter: 'blur(16px)' }}>
      <div className="px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16">
          <div className="flex items-center shrink-0 gap-2">
            <span className="lg:hidden"><IconButton icon={Menu} label="Abrir menu" variant="secondary" onClick={onAbrirMenu} /></span>
            <img src="/brand/horizontal-cor.svg" alt="Meta Auditoria" className="h-8 w-auto dark:hidden" />
            <img src="/brand/horizontal-negativo.svg" alt="Meta Auditoria" className="h-8 w-auto hidden dark:block" />
            <span className="mx-3 h-8 w-px bg-line hidden sm:block" aria-hidden="true" />
            <img src="/brand/prefeitura-ubatuba.png" alt="Prefeitura de Ubatuba" title="Prefeitura de Ubatuba" className="h-9 w-auto hidden sm:block" />
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <IconButton icon={darkMode ? Sun : Moon} label={darkMode ? 'Ativar tema claro' : 'Ativar tema escuro'} variant="secondary" onClick={onToggleDarkMode} />

            <div className="relative" ref={menuRef}>
              <button type="button" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu}
                className="focus-ring flex items-center gap-2 rounded-full pl-1 pr-3 py-1 bg-surface border border-line shadow-sm hover:bg-surface-sunken transition-colors">
                <Avatar name={user?.nome || '?'} size={32} />
                <span className="hidden xl:block text-left min-w-0">
                  <span className="block text-label text-ink truncate max-w-[140px]">{user?.nome}</span>
                </span>
                <Icon name="chevron-down" size={16} />
              </button>
              {menu && user ? (
                <div className="ma-popover" role="menu">
                  <div className="p-3 border-b border-line mb-1">
                    <div className="text-body-strong text-ink">{user.nome}</div>
                    <div className="text-caption text-ink-muted mb-2">{user.cargo} · <span className="font-mono">{user.email}</span></div>
                    <Badge tone="brand" icon={false}>{rotuloPerfil(user.perfil)}</Badge>
                  </div>
                  <button type="button" role="menuitem" className="ma-menuitem" onClick={() => { setMenu(false); onChangePassword(); }}>
                    <Icon name={KeyRound} size={18} /> Alterar senha
                  </button>
                  <button type="button" role="menuitem" className="ma-menuitem" onClick={() => { setMenu(false); logout(); }}>
                    <Icon name={LogOut} size={18} /> Sair
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

      </div>
    </header>
  );
}
