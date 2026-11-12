import { useEffect, useRef, useState } from 'react';
import { Building2, FileSpreadsheet, LogOut, Moon, KeyRound, Sun, Users2, Briefcase, UserCheck, Link2, Layers } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import type { Competencia, InconsistenciasResumo } from '../types';
import { Avatar, Badge, IconButton, NavMenu, Select, type NavMenuGroup } from '../ui';
import { Icon } from '../ui';

interface HeaderProps {
  activeTab: string;
  activeSubtab?: string;
  onNavigate: (tab: string, subtab?: string) => void;
  competencias: Competencia[];
  selectedCompetenciaId: string;
  onSelectCompetencia: (id: string) => void;
  onChangePassword: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  inconsistenciasResumo?: InconsistenciasResumo | null;
}

const ESTADOS: Record<string, { tone: 'success' | 'warning' | 'neutral'; label: string }> = {
  aberta: { tone: 'success', label: 'Aberta' },
  em_preparacao: { tone: 'warning', label: 'Em preparação' },
  encerrada: { tone: 'neutral', label: 'Encerrada' },
};

export function Header({
  activeTab, activeSubtab, onNavigate, competencias, selectedCompetenciaId, onSelectCompetencia, onChangePassword,
  darkMode, onToggleDarkMode, inconsistenciasResumo,
}: HeaderProps) {
  const { user, isDev, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const selectedComp = competencias.find((c) => c.id === selectedCompetenciaId);
  const total = inconsistenciasResumo?.total || 0;
  const criticas = inconsistenciasResumo?.criticas || 0;

  useEffect(() => {
    if (!menu) return;
    const fora = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [menu]);

  // Ids dos itens do menu: "tab" ou "tab:subtab" (atalhos de Cadastros).
  const groups: NavMenuGroup[] = [
    { id: 'operacao', label: 'Operação', icon: 'clipboard-check', items: [
      { id: 'acompanhamento', label: 'Acompanhamento', icon: 'clipboard-check' },
      { id: 'dashboard', label: 'Painel geral', icon: 'layout-dashboard' },
    ] },
    { id: 'gestao', label: 'Gestão', icon: Layers, items: [
      { id: 'contratos', label: 'Contratos e convênios', icon: 'file-text' },
      { id: 'cadastros:unidades', label: 'Unidades', icon: Building2, section: 'Cadastros da rede' },
      { id: 'cadastros:equipes', label: 'Equipes', icon: Users2 },
      { id: 'cadastros:cargos', label: 'Cargos e CBOs', icon: Briefcase },
      { id: 'cadastros:profissionais', label: 'Profissionais', icon: UserCheck },
      { id: 'cadastros:vinculos', label: 'Vínculos', icon: Link2 },
    ] },
    { id: 'controle', label: 'Controle', icon: 'triangle-alert', items: [
      { id: 'inconsistencias', label: 'Inconsistências e alertas', icon: 'triangle-alert', badge: total, badgeTone: criticas > 0 ? 'danger' : 'warning' },
      { id: 'import_export', label: 'Importação e exportação', icon: FileSpreadsheet },
    ] },
    // Administração só aparece para o perfil dev (o servidor também exige dev).
    ...(isDev ? [{ id: 'sistema', label: 'Sistema', icon: 'shield-check' as const, items: [
      { id: 'administracao', label: 'Administração', icon: 'shield-check' as const },
    ] }] : []),
  ];
  const valorAtivo = activeTab === 'cadastros' ? `cadastros:${activeSubtab || 'profissionais'}` : activeTab;
  const aoEscolher = (id: string) => { const [tab, sub] = id.split(':'); onNavigate(tab, sub); };
  const estado = selectedComp ? ESTADOS[selectedComp.estado] : undefined;

  return (
    <header className="sticky top-0 z-40 bg-surface-glass backdrop-blur-md border-b border-line" style={{ WebkitBackdropFilter: 'blur(16px)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex items-center justify-between gap-3 h-16">
          <div className="flex items-center min-w-0 shrink-0">
            <img src="/brand/horizontal-cor.svg" alt="Meta Auditoria" className="h-8 w-auto dark:hidden" />
            <img src="/brand/horizontal-negativo.svg" alt="Meta Auditoria" className="h-8 w-auto hidden dark:block" />
          </div>

          <NavMenu groups={groups} value={valorAtivo} onChange={aoEscolher} mobileExtra={
            <div className="md:hidden flex items-center gap-2 flex-wrap">
              <Select aria-label="Competência ativa" fieldClassName="!min-w-[150px]" className="!h-10" value={selectedCompetenciaId} onChange={(e) => onSelectCompetencia(e.target.value)}>
                {competencias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </Select>
              {estado ? <Badge tone={estado.tone} icon={estado.tone === 'neutral' ? false : undefined}>{estado.label}</Badge> : null}
            </div>} />

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex items-center gap-2">
              <Select aria-label="Competência ativa" fieldClassName="!min-w-[170px]" className="!h-10" value={selectedCompetenciaId} onChange={(e) => onSelectCompetencia(e.target.value)}>
                {competencias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </Select>
              {estado ? <Badge tone={estado.tone} icon={estado.tone === 'neutral' ? false : undefined}>{estado.label}</Badge> : null}
            </div>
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
                    <Badge tone="brand" icon={false}>{user.perfil === 'dev' ? 'Dev' : 'Padrão'}</Badge>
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
