import { Button, Input, Select, Tabs } from '../ui';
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
            <span className="w-1.5 h-1.5 rounded-full bg-danger-strong animate-pulse"></span>
            Crítica • Risco Imediato
          </span>
        );
      case 'alta':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-warning-soft text-warning border border-warning/30">
            <span className="w-1.5 h-1.5 rounded-full bg-warning-strong"></span>
            Alta • Pendência Operacional
          </span>
        );
      case 'media':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-warning-soft text-warning border border-warning/30">
            <span className="w-1.5 h-1.5 rounded-full bg-warning-strong"></span>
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
      equipes: { label: 'Equipes', icon: Users },
      metas: { label: 'Metas Contratuais', icon: Target },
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
      {/* Ações do diagnóstico */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-ink-muted">Diagnóstico de vínculos, metas, cargos e contratos de {competencia.nome}.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" icon="download" onClick={handleExportReport}>Exportar relatório</Button>
          <Button icon={RefreshCw} onClick={onRefresh} disabled={loading}>{loading ? 'Analisando…' : 'Reavaliar'}</Button>
        </div>
      </div>

      {/* Severidade: os cartões filtram a lista */}
      <div className="ma-sevgrid">
        {([
          ['todas', 'Total de pendências', resumo?.total, 'Em todas as categorias', ''],
          ['critica', 'Críticas', resumo?.criticas, 'Bloqueios e ilegalidades', 'is-danger'],
          ['alta', 'Altas', resumo?.altas, 'Pendências de ACS', 'is-warning'],
          ['media', 'Médias', resumo?.medias, 'CBO e metas órfãs', 'is-warning'],
          ['informativa', 'Informativas', resumo?.informativas, 'Cargos sem vínculos', 'is-info'],
        ] as const).map(([id, rotulo, valor, dica, tom]) => (
          <button key={id} type="button" className={`ma-card ma-sev ${tom}`}
            aria-pressed={id === 'todas' ? selectedSeverity === 'todas' && selectedCategory === 'todas' : selectedSeverity === id}
            onClick={() => {
              if (id === 'todas') { setSelectedSeverity('todas'); setSelectedCategory('todas'); }
              else setSelectedSeverity(selectedSeverity === id ? 'todas' : id);
            }}>
            <span className="ma-sev__label">{rotulo}</span>
            <strong>{valor || 0}</strong>
            <small>{dica}</small>
          </button>
        ))}
      </div>

      {/* Filtros */}
      <div className="ma-card flex flex-col gap-4">
        <div className="min-w-0">
          <Tabs variant="segmented" value={selectedCategory} onChange={setSelectedCategory} items={[
            { id: 'todas', label: 'Todas', count: resumo?.total },
            { id: 'vinculos', label: 'Vínculos e RH', count: resumo?.por_categoria.vinculos },
            { id: 'equipes', label: 'Equipes', count: resumo?.por_categoria.equipes },
            { id: 'metas', label: 'Metas contratuais', count: resumo?.por_categoria.metas },
            { id: 'cargos', label: 'Cargos e CBO', count: resumo?.por_categoria.cargos },
            { id: 'contratos', label: 'Contratos e aditivos', count: resumo?.por_categoria.contratos },
          ]} />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <Input fieldClassName="flex-[1_1_16rem]" label="Buscar" icon="search" type="search" value={searchTerm}
            placeholder="Profissional, cargo, unidade ou impacto" onChange={(e) => setSearchTerm(e.target.value)} />
          <Select fieldClassName="flex-[0_1_15rem]" label="Severidade" value={selectedSeverity} onChange={(e) => setSelectedSeverity(e.target.value)}>
            <option value="todas">Todas as severidades</option>
            <option value="critica">Apenas críticas</option>
            <option value="alta">Apenas altas</option>
            <option value="media">Apenas médias</option>
            <option value="informativa">Apenas informativas</option>
          </Select>
        </div>
      </div>

      {/* List of Inconsistencies */}
      {loading ? (
        <div className="p-16 text-center ma-card">
          <div className="w-8 h-8 border-4 border-accent-ink border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-xs font-semibold text-ink-muted">Executando varredura e diagnóstico de inconsistências...</p>
        </div>
      ) : filteredItens.length === 0 ? (
        <div className="p-16 text-center ma-card space-y-3">
          <div className="w-12 h-12 rounded-full bg-success-soft text-success flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink">
              Nenhuma inconsistência encontrada para os filtros selecionados!
            </h3>
            <p className="text-xs text-ink-muted mt-1 max-w-md mx-auto">
              Os vínculos, metas contratuais pactuadas e cadastros estão consistentes e sem impedimentos para o fluxo do projeto.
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
              Use "Resolver" para ir direto à área de ajuste
            </span>
          </div>

          {filteredItens.map((item) => {
            return (
              <div
                key={item.id}
                className="ma-card !p-5 space-y-4"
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

                  <span className="text-[11px] font-mono text-ink-subtle wrap-anywhere">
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
                    <p className="text-xs text-danger leading-snug font-medium">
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
                      <p className="text-xs text-accent-ink leading-snug mt-1">
                        {item.acao_sugerida}
                      </p>
                    </div>

                    {item.link_acao && (
                      <Button size="sm" variant="dark" iconRight="arrow-up-right" className="self-start"
                        onClick={() => onNavigateTab(item.link_acao!.tab, item.link_acao!.subtab, item.link_acao!.filtro)}>
                        Resolver
                      </Button>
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
