import React, { useState } from 'react';
import {
  Calendar,
  LayoutDashboard,
  TableProperties,
  Building2,
  FileSpreadsheet,
  History,
  Moon,
  Sun,
  UserCheck,
  ShieldCheck,
  ChevronDown,
  FileText,
  UserPlus,
  AlertTriangle,
  Bell,
} from 'lucide-react';
import { Competencia, User, InconsistenciasResumo } from '../types';

interface HeaderProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  competencias: Competencia[];
  selectedCompetenciaId: string;
  onSelectCompetencia: (id: string) => void;
  currentUser: User | null;
  users: User[];
  onSelectUser: (user: User) => void;
  onOpenOperadoresModal: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  inconsistenciasResumo?: InconsistenciasResumo | null;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  competencias,
  selectedCompetenciaId,
  onSelectCompetencia,
  currentUser,
  users,
  onSelectUser,
  onOpenOperadoresModal,
  darkMode,
  onToggleDarkMode,
  inconsistenciasResumo,
}) => {
  const [showUserDropdown, setShowUserDropdown] = useState<boolean>(false);
  const selectedComp = competencias.find((c) => c.id === selectedCompetenciaId);

  const totalInconsistencias = inconsistenciasResumo?.total || 0;
  const criticasCount = inconsistenciasResumo?.criticas || 0;

  const getStatusBadge = (estado?: string) => {
    switch (estado) {
      case 'aberta':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
            Aberta
          </span>
        );
      case 'em_preparacao':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1.5"></span>
            Em preparação
          </span>
        );
      case 'encerrada':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mr-1.5"></span>
            Encerrada
          </span>
        );
      default:
        return null;
    }
  };

  const navItems = [
    { id: 'acompanhamento', label: 'Acompanhamento', icon: TableProperties },
    { id: 'dashboard', label: 'Painel Geral', icon: LayoutDashboard },
    { id: 'contratos', label: 'Contratos e Convênios', icon: FileText },
    { id: 'cadastros', label: 'Cadastros da Rede', icon: Building2 },
    {
      id: 'inconsistencias',
      label: 'Inconsistências & Alertas',
      icon: AlertTriangle,
      badge: totalInconsistencias,
      isAlert: criticasCount > 0,
    },
    { id: 'import_export', label: 'Importação / Exportação', icon: FileSpreadsheet },
    { id: 'auditoria', label: 'Auditoria & Logs', icon: History },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors">
      {/* Top Bar with Institutional Branding */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & System Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-gradient-to-br from-blue-600 to-teal-600 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
              <ShieldCheck className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate">
                <span className="text-[10px] sm:text-xs uppercase tracking-wider font-bold text-blue-700 dark:text-blue-400 truncate">
                  SMS Ubatuba
                </span>
                <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">•</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium hidden sm:inline">
                  Secretaria de Saúde
                </span>
              </div>
              <h1 className="text-xs sm:text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
                Sistema de Metas de Saúde
              </h1>
            </div>
          </div>

          {/* Center: Competência Selector */}
          <div className="hidden md:flex items-center gap-3 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <div className="flex flex-col">
              <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-400">
                Competência Ativa
              </span>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Selecionar Competência Ativa"
                  value={selectedCompetenciaId}
                  onChange={(e) => onSelectCompetencia(e.target.value)}
                  className="bg-transparent text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none pr-2"
                >
                  {competencias.map((comp) => (
                    <option key={comp.id} value={comp.id} className="text-slate-900 dark:bg-slate-800 dark:text-white">
                      {comp.nome}
                    </option>
                  ))}
                </select>
                {getStatusBadge(selectedComp?.estado)}
              </div>
            </div>
          </div>

          {/* Right: Notification Bell, Operator Badge, Switcher & Theme Toggle */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Notification Bell Button */}
            <button
              type="button"
              onClick={() => setActiveTab('inconsistencias')}
              title={
                totalInconsistencias > 0
                  ? `${totalInconsistencias} inconsistência(s) encontrada(s) no sistema. Clique para conferir.`
                  : 'Nenhuma inconsistência detectada'
              }
              className={`relative p-2 rounded-xl border transition ${
                criticasCount > 0
                  ? 'bg-red-50 hover:bg-red-100 text-red-600 border-red-200 dark:bg-red-950/50 dark:hover:bg-red-900/50 dark:text-red-400 dark:border-red-800'
                  : totalInconsistencias > 0
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-800'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700'
              }`}
            >
              <Bell className="w-4 h-4" />
              {totalInconsistencias > 0 && (
                <span
                  className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full flex items-center justify-center text-white shadow-xs ${
                    criticasCount > 0 ? 'bg-red-600 animate-pulse' : 'bg-amber-500'
                  }`}
                >
                  {totalInconsistencias}
                </span>
              )}
            </button>

            {/* Operator chip & switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowUserDropdown(!showUserDropdown)}
                className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-1.5 rounded-xl cursor-pointer transition border border-slate-200 dark:border-slate-700 text-left"
                title="Sessão ativa de Operador: clique para gerenciar ou trocar operador"
              >
                <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0 shadow-xs">
                  {currentUser?.nome ? currentUser.nome.charAt(0).toUpperCase() : 'O'}
                </div>
                <div className="text-left hidden sm:block">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 line-clamp-1 max-w-[160px]">
                    {currentUser?.nome || 'Operador'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5">
                    <span className="font-semibold text-blue-600 dark:text-blue-400 truncate max-w-[120px]">
                      {currentUser?.cargo || 'Operador do Sistema'}
                    </span>
                    <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600"></span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold uppercase text-[9px]">Operador</span>
                  </div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {/* Dropdown */}
              {showUserDropdown && (
                <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-700/60">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider block">
                        Operador em Atividade
                      </span>
                      <span className="text-[10px] font-bold bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-300 px-2 py-0.5 rounded-full">
                        Perfil Único: Operador
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      Todas as ações, edições e lançamentos são gravados com seu nome e cargo na auditoria.
                    </p>
                  </div>

                  <div className="max-h-56 overflow-y-auto py-1 divide-y divide-slate-100 dark:divide-slate-700/40">
                    {users.map((u) => (
                      <button
                        key={u.id}
                        onClick={() => {
                          onSelectUser(u);
                          setShowUserDropdown(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs flex flex-col rounded-xl transition ${
                          currentUser?.id === u.id
                            ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{u.nome}</span>
                          {currentUser?.id === u.id && (
                            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400">Ativo</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                          <span className="font-medium text-slate-600 dark:text-slate-300">{u.cargo || 'Operador'}</span>
                          <span>•</span>
                          <span className="font-mono">{u.email}</span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="p-2 border-t border-slate-100 dark:border-slate-700/60">
                    <button
                      onClick={() => {
                        setShowUserDropdown(false);
                        onOpenOperadoresModal();
                      }}
                      className="w-full py-2 px-3 text-xs font-semibold text-center text-blue-600 dark:text-blue-400 bg-blue-50/80 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 rounded-xl transition flex items-center justify-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Gerenciar / Cadastrar Operadores</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Dark mode button */}
            <button
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </div>

        {/* Mobile Competência Bar */}
        <div className="md:hidden flex items-center justify-between py-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">Mês:</span>
            <select
              aria-label="Selecionar Competência Ativa Mobile"
              value={selectedCompetenciaId}
              onChange={(e) => onSelectCompetencia(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100"
            >
              {competencias.map((comp) => (
                <option key={comp.id} value={comp.id} className="dark:bg-slate-800">
                  {comp.nome}
                </option>
              ))}
            </select>
          </div>
          {getStatusBadge(selectedComp?.estado)}
        </div>

        {/* Navigation Tabs */}
        <nav className="flex space-x-1 sm:space-x-3 overflow-x-auto no-scrollbar py-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`flex items-center gap-2 px-3 py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap transition-colors relative ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : item.isAlert ? 'text-red-500' : 'text-slate-500 dark:text-slate-400'}`} />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`ml-1 text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                      isActive
                        ? 'bg-white/25 text-white'
                        : item.isAlert
                        ? 'bg-red-500 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
