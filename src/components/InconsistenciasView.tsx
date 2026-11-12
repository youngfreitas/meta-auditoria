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
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-danger-soft text-danger border border-danger/30">
            <span className="w-1.5 h-1.5 rounded-full bg-danger animate-pulse"></span>
            Crítica • Risco Imediato
          </span>
        );
      case 'alta':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-warning-soft text-warning border border-warning/30">
            <span className="w-1.5 h-1.5 rounded-full bg-warning"></span>
            Alta • Pendência Operacional
          </span>
        );
      case 'media':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-soft text-warning border border-warning/30">
            <span className="w-1.5 h-1.5 rounded-full bg-warning"></span>
            Média • Regularização
          </span>
        );
      case 'informativa':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-soft text-accent-ink border border-accent-ink/30">
            <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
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
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-sm text-[11px] font-semibold bg-surface-sunken text-ink border border-line">
        <Icon className="w-3 h-3 text-ink-muted" />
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
      <div className="bg-surface rounded-xl p-6 border border-line shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="w-12 h-12 rounded-lg bg-primary text-white flex items-center justify-center shadow-lg shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-ink">
                Sistema de Notificação de Inconsistências
              </h2>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-surface-sunken text-ink-muted">
                Competência: {competencia.nome}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Diagnóstico preventivo de integridade: aponta inconformidades em vínculos, metas, equipes, cargos e contratos que podem travar o fluxo operacional.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end md:self-auto">
          <button
            onClick={handleExportReport}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-ink bg-surface-sunken hover:bg-line rounded-md transition"
            title="Exportar planilha CSV com todas as inconsistências"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Relatório</span>
          </button>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-on-primary bg-primary hover:bg-primary-hover rounded-full shadow-sm transition disabled:opacity-60"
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
          className={`p-4 rounded-lg border transition cursor-pointer ${
 selectedSeverity ==='todas'&& selectedCategory ==='todas'
 ?'bg-accent-soft/70 border-accent-ink/30 shadow-sm'
 :'bg-surface border-line hover:border-line'
 }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-ink-subtle">Total Apontado</div>
          <div className="text-2xl font-black text-ink mt-1">
            {resumo?.total || 0}
          </div>
          <div className="text-[10px] text-ink-muted mt-1">Em todas as categorias</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'critica' ? 'todas' : 'critica')}
          className={`p-4 rounded-lg border transition cursor-pointer ${
 selectedSeverity ==='critica'
 ?'bg-danger-soft/80 border-danger shadow-sm'
 :'bg-surface border-line hover:border-danger/30'
 }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-danger flex items-center justify-between">
            <span>Críticas</span>
            <span className="w-2 h-2 rounded-full bg-danger animate-pulse"></span>
          </div>
          <div className="text-2xl font-black text-danger mt-1">
            {resumo?.criticas || 0}
          </div>
          <div className="text-[10px] text-danger/80 mt-1">Bloqueios & ilegalidades</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'alta' ? 'todas' : 'alta')}
          className={`p-4 rounded-lg border transition cursor-pointer ${
 selectedSeverity ==='alta'
 ?'bg-warning-soft/80 border-warning shadow-sm'
 :'bg-surface border-line hover:border-warning/30'
 }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-warning">
            Altas
          </div>
          <div className="text-2xl font-black text-warning mt-1">
            {resumo?.altas || 0}
          </div>
          <div className="text-[10px] text-warning/80 mt-1">Pendências de equipe/ACS</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'media' ? 'todas' : 'media')}
          className={`p-4 rounded-lg border transition cursor-pointer ${
 selectedSeverity ==='media'
 ?'bg-warning-soft/80 border-warning shadow-sm'
 :'bg-surface border-line hover:border-warning/30'
 }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-warning">
            Médias
          </div>
          <div className="text-2xl font-black text-warning mt-1">
            {resumo?.medias || 0}
          </div>
          <div className="text-[10px] text-warning/80 mt-1">CBO / Metas órfãs</div>
        </div>

        <div
          onClick={() => setSelectedSeverity(selectedSeverity === 'informativa' ? 'todas' : 'informativa')}
          className={`p-4 rounded-lg border transition cursor-pointer col-span-2 sm:col-span-1 ${
 selectedSeverity ==='informativa'
 ?'bg-accent-soft/80 border-accent-ink shadow-sm'
 :'bg-surface border-line hover:border-accent-ink/30'
 }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-accent-ink">
            Informativas
          </div>
          <div className="text-2xl font-black text-accent-ink mt-1">
            {resumo?.informativas || 0}
          </div>
          <div className="text-[10px] text-accent-ink/80 mt-1">Cargos sem vínculos</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-surface rounded-lg p-4 border border-line shadow-sm space-y-3">
        {/* Category Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <span className="text-xs font-bold text-ink-subtle mr-1 flex items-center gap-1 shrink-0">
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
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition flex items-center gap-1.5 ${
 isSelected
 ?'bg-primary text-on-primary shadow-sm'
 :'bg-surface-sunken text-ink-muted hover:bg-line'
 }`}
              >
                <span>{cat.label}</span>
                {cat.count !== undefined && (
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
 isSelected ?'bg-primary text-on-primary':'bg-line text-ink'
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
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-1 border-t border-line">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-ink-subtle" />
            <input
              type="text"
              placeholder="Buscar por termo, profissional, cargo, unidade ou impacto no fluxo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-surface-sunken border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-focus-ring"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
            <select
              aria-label="Filtrar por Severidade"
              value={selectedSeverity}
              onChange={(e) => setSelectedSeverity(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-surface-sunken border border-line rounded-md focus:outline-none focus:ring-2 focus:ring-focus-ring text-ink w-full sm:w-auto"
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
        <div className="p-16 text-center bg-surface rounded-xl border border-line">
          <div className="w-8 h-8 border-4 border-accent-ink border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-xs font-semibold text-ink-muted">Executando varredura e diagnóstico de inconsistências...</p>
        </div>
      ) : filteredItens.length === 0 ? (
        <div className="p-16 text-center bg-surface rounded-xl border border-line space-y-3">
          <div className="w-12 h-12 rounded-full bg-success-soft text-success flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">
              Nenhuma inconsistência encontrada para os filtros selecionados!
            </h3>
            <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">
              Os vínculos, metas contratuais pactuadas, equipes e cadastros estão consistentes e sem impedimentos para o fluxo do projeto.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-ink-muted">
              Exibindo {filteredItens.length} de {resumo?.total || 0} apontamentos
            </span>
            <span className="text-[11px] text-ink-subtle">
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
                className={`bg-surface rounded-lg p-5 border border-line shadow-sm space-y-4 transition hover:border-line ${severityBorderColor}`}
              >
                {/* Header of Item */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {getSeverityBadge(item.severidade)}
                    {getCategoryBadge(item.categoria)}
                    {item.unidade_nome && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-surface-sunken text-ink-muted">
                        {item.unidade_nome}
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] font-mono text-ink-subtle truncate">
                    Alvo: <strong>{item.entidade_nome}</strong>
                  </span>
                </div>

                {/* Title & Description */}
                <div>
                  <h4 className="text-sm font-bold text-ink flex items-center gap-2">
                    {item.titulo}
                  </h4>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                    {item.descricao}
                  </p>
                </div>

                {/* Impact in Flow & Recommended Action Box */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* How it hinders workflow */}
                  <div className="p-3.5 rounded-md bg-danger-soft/60 border border-danger/70 space-y-1">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-danger flex items-center gap-1">
                      <AlertOctagon className="w-3.5 h-3.5" />
                      Por que atrapalha o fluxo do projeto:
                    </span>
                    <p className="text-xs text-danger/90 leading-snug font-medium">
                      {item.impacto_fluxo}
                    </p>
                  </div>

                  {/* Suggested resolution */}
                  <div className="p-3.5 rounded-md bg-accent-soft/60 border border-accent-ink/70 flex flex-col justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-accent-ink flex items-center gap-1">
                        <Info className="w-3.5 h-3.5" />
                        Ação recomendada para correção:
                      </span>
                      <p className="text-xs text-accent-ink/90 leading-snug mt-1">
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
                        className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary-hover text-on-primary rounded-full text-xs font-semibold shadow-sm transition"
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
