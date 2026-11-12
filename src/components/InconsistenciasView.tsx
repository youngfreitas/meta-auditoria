import React, { useState } from 'react';
import {
  AlertTriangle,
  AlertOctagon,
  Info,
  CheckCircle2,
  RefreshCw,
  Search,
  ExternalLink,
  Filter,
  Download,
  Layers,
  FileText,
  Users,
  Building2,
  Briefcase,
  Target,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { InconsistenciasResumo, Inconsistencia, InconsistenciaCategoria, InconsistenciaSeveridade, Competencia } from '../types';

interface InconsistenciasViewProps {
  resumo: InconsistenciasResumo | null;
  loading: boolean;
  onRefresh: () => void;
  competencia: Competencia;
  onNavigateTab: (tab: string, subtab?: string, filtro?: string) => void;
}

export const InconsistenciasView: React.FC<InconsistenciasViewProps> = ({
  resumo,
  loading,
  onRefresh,
  competencia,
  onNavigateTab,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [selectedSeverity, setSelectedSeverity] = useState<string>('todas');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const itens = resumo?.itens || [];

  const filteredItens = itens.filter((item) => {
    if (selectedCategory !== 'todas' && item.categoria !== selectedCategory) return false;
    if (selectedSeverity !== 'todas' && item.severidade !== selectedSeverity) return false;
    if (searchTerm.trim() !== '') {
      const term = searchTerm.toLowerCase();
      const matchText = `${item.titulo} ${item.descricao} ${item.entidade_nome} ${item.unidade_nome || ''} ${item.impacto_fluxo}`.toLowerCase();
      if (!matchText.includes(term)) return false;
    }
    return true;
  });

  const getSeverityBadge = (sev: InconsistenciaSeveridade) => {
    switch (sev) {
      case 'critica':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300 border border-red-300 dark:border-red-800">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse"></span>
            Crítica • Risco Imediato
          </span>
        );
      case 'alta':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300 border border-orange-300 dark:border-orange-800">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
            Alta • Pendência Operacional
          </span>
        );
      case 'media':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Média • Regularização
          </span>
        );
      case 'informativa':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            Informativa
          </span>
        );
    }
  };

  const getCategoryBadge = (cat: InconsistenciaCategoria) => {
    const map: Record<InconsistenciaCategoria, { label: string; icon: any }> = {
      vinculos: { label: 'Vínculos & RH', icon: Users },
      metas: { label: 'Metas Contratuais', icon: Target },
      equipes: { label: 'Equipes de Saúde', icon: Layers },
      cargos: { label: 'Cargos & CBO', icon: Briefcase },
      contratos: { label: 'Contratos & Aditivos', icon: FileText },
    };
    const c = map[cat];
    const Icon = c.icon;
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
        <Icon className="w-3 h-3 text-slate-500" />
        <span>{c.label}</span>
      </span>
    );
  };

  const handleExportReport = () => {
    if (!filteredItens || filteredItens.length === 0) {
      alert('Nenhuma inconsistência listada para exportar.');
      return;
    }

    const header = ['ID', 'Severidade', 'Categoria', 'Título', 'Entidade', 'Unidade', 'Descrição', 'Impacto no Fluxo', 'Ação Sugerida'];
    const rows = filteredItens.map((i) => [
      `"${i.id}"`,
      `"${i.severidade.toUpperCase()}"`,
      `"${i.categoria.toUpperCase()}"`,
      `"${i.titulo.replace(/"/g, '""')}"`,
      `"${i.entidade_nome.replace(/"/g, '""')}"`,
      `"${(i.unidade_nome || '-').replace(/"/g, '""')}"`,
      `"${i.descricao.replace(/"/g, '""')}"`,
      `"${i.impacto_fluxo.replace(/"/g, '""')}"`,
      `"${i.acao_sugerida.replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `relatorio_inconsistencias_${competencia.id}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-red-600 text-white flex items-center justify-center shadow-lg shadow-amber-500/20 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Sistema de Notificação de Inconsistências
              </h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Competência: {competencia.nome}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Diagnóstico preventivo de integridade: aponta inconformidades em vínculos, metas, equipes, cargos e contratos que podem travar o fluxo operacional.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-auto">
          <button
            onClick={handleExportReport}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-xl transition"
            title="Exportar planilha CSV com todas as inconsistências"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Relatório</span>
          </button>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Analisando...' : 'Reavaliar Integridade'}</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <div
          onClick={() => {
            setSelectedSeverity('todas');
            setSelectedCategory('todas');
          }}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            selectedSeverity === 'todas' && selectedCategory === 'todas'
              ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Apontado</div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
            {resumo?.total || 0}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Em todas as categorias</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'critica' ? 'todas' : 'critica')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            selectedSeverity === 'critica'
              ? 'bg-red-50/80 dark:bg-red-950/50 border-red-400 dark:border-red-700 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-red-300'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center justify-between">
            <span>Críticas</span>
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
          </div>
          <div className="text-2xl font-black text-red-600 dark:text-red-400 mt-1">
            {resumo?.criticas || 0}
          </div>
          <div className="text-[10px] text-red-600/80 dark:text-red-400/80 mt-1">Bloqueios & ilegalidades</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'alta' ? 'todas' : 'alta')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            selectedSeverity === 'alta'
              ? 'bg-orange-50/80 dark:bg-orange-950/50 border-orange-400 dark:border-orange-700 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-orange-300'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            Altas
          </div>
          <div className="text-2xl font-black text-orange-600 dark:text-orange-400 mt-1">
            {resumo?.altas || 0}
          </div>
          <div className="text-[10px] text-orange-600/80 dark:text-orange-400/80 mt-1">Pendências de equipe/ACS</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'media' ? 'todas' : 'media')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            selectedSeverity === 'media'
              ? 'bg-amber-50/80 dark:bg-amber-950/50 border-amber-400 dark:border-amber-700 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-300'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Médias
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
            {resumo?.medias || 0}
          </div>
          <div className="text-[10px] text-amber-600/80 dark:text-amber-400/80 mt-1">CBO / Metas órfãs</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'informativa' ? 'todas' : 'informativa')}
          className={`p-4 rounded-2xl border transition cursor-pointer col-span-2 sm:col-span-1 ${
            selectedSeverity === 'informativa'
              ? 'bg-blue-50/80 dark:bg-blue-950/50 border-blue-400 dark:border-blue-700 shadow-xs'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-300'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Informativas
          </div>
          <div className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">
            {resumo?.informativas || 0}
          </div>
          <div className="text-[10px] text-blue-600/80 dark:text-blue-400/80 mt-1">Cargos sem vínculos</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        {/* Category Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <span className="text-xs font-bold text-slate-400 mr-1 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" />
            <span>Categoria:</span>
          </span>

          {[
            { id: 'todas', label: 'Todas as Categorias', count: resumo?.total },
            { id: 'vinculos', label: 'Vínculos & RH', count: resumo?.por_categoria.vinculos },
            { id: 'metas', label: 'Metas Contratuais', count: resumo?.por_categoria.metas },
            { id: 'equipes', label: 'Equipes de Saúde', count: resumo?.por_categoria.equipes },
            { id: 'cargos', label: 'Cargos & CBO', count: resumo?.por_categoria.cargos },
            { id: 'contratos', label: 'Contratos & Aditivos', count: resumo?.por_categoria.contratos },
          ].map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/20'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{cat.label}</span>
                {cat.count !== undefined && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      isSelected ? 'bg-blue-700 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cat.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search & Severity Selector */}
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por termo, profissional, cargo, unidade ou impacto no fluxo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <select
              aria-label="Filtrar por Severidade"
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800 dark:text-white w-full sm:w-auto"
            >
              <option value="todas">Todas as Severidades</option>
              <option value="critica">Apenas Críticas</option>
              <option value="alta">Apenas Altas</option>
              <option value="media">Apenas Médias</option>
              <option value="informativa">Apenas Informativas</option>
            </select>
          </div>
        </div>
      </div>

      {/* List of Inconsistencies */}
      {loading ? (
        <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-xs font-semibold text-slate-500">Executando varredura e diagnóstico de inconsistências...</p>
        </div>
      ) : filteredItens.length === 0 ? (
        <div className="p-16 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Nenhuma inconsistência encontrada para os filtros selecionados!
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              Os vínculos, metas contratuais pactuadas, equipes e cadastros estão consistentes e sem impedimentos para o fluxo do projeto.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Exibindo {filteredItens.length} de {resumo?.total || 0} apontamentos
            </span>
            <span className="text-[11px] text-slate-400">
              Clique em "Corrigir / Resolver" para ir direto à área de ajuste
            </span>
          </div>

          {filteredItens.map((item) => {
            const severityBorderColor =
              item.severidade === 'critica'
                ? 'border-l-4 border-l-red-500'
                : item.severidade === 'alta'
                ? 'border-l-4 border-l-orange-500'
                : item.severidade === 'media'
                ? 'border-l-4 border-l-amber-500'
                : 'border-l-4 border-l-blue-500';

            return (
              <div
                key={item.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 transition hover:border-slate-300 dark:hover:border-slate-700 ${severityBorderColor}`}
              >
                {/* Header of Item */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {getSeverityBadge(item.severidade)}
                    {getCategoryBadge(item.categoria)}
                    {item.unidade_nome && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {item.unidade_nome}
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] font-mono text-slate-400 truncate">
                    Alvo: <strong>{item.entidade_nome}</strong>
                  </span>
                </div>

                {/* Title & Description */}
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {item.titulo}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {item.descricao}
                  </p>
                </div>

                {/* Impact in Flow & Recommended Action Box */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* How it hinders workflow */}
                  <div className="p-3.5 rounded-xl bg-red-50/60 dark:bg-red-950/20 border border-red-200/70 dark:border-red-900/40 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-red-800 dark:text-red-300 flex items-center gap-1">
                      <AlertOctagon className="w-3.5 h-3.5" />
                      Por que atrapalha o fluxo do projeto:
                    </span>
                    <p className="text-xs text-red-900/90 dark:text-red-200/90 leading-snug font-medium">
                      {item.impacto_fluxo}
                    </p>
                  </div>

                  {/* Suggested resolution */}
                  <div className="p-3.5 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/40 flex flex-col justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-blue-800 dark:text-blue-300 flex items-center gap-1">
                        <Info className="w-3.5 h-3.5" />
                        Ação recomendada para correção:
                      </span>
                      <p className="text-xs text-blue-900/90 dark:text-blue-200/90 leading-snug mt-1">
                        {item.acao_sugerida}
                      </p>
                    </div>

                    {item.link_acao && (
                      <button
                        onClick={() =>
                          onNavigateTab(
                            item.link_acao!.tab,
                            item.link_acao!.subtab,
                            item.link_acao!.filtro
                          )
                        }
                        className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold shadow-xs transition"
                      >
                        <span>Resolver / Corrigir</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
