import React, { useState, useEffect } from 'react';
import {
  Users,
  Target,
  CheckCircle2,
  Clock,
  AlertCircle,
  BarChart3,
  TrendingUp,
  Activity,
  Layers,
  Sparkles,
} from 'lucide-react';
import { Competencia, DashboardStats } from '../types';
import { api } from '../services/api';

interface DashboardViewProps {
  competencia: Competencia;
  onGoToAcompanhamento: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  competencia,
  onGoToAcompanhamento,
}) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const loadStats = async () => {
      try {
        setLoading(true);
        const data = await api.getDashboardStats(competencia.id);
        setStats(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    loadStats();
  }, [competencia.id]);

  if (loading || !stats) {
    return (
      <div className="flex items-center justify-center p-12 bg-surface rounded-sm border border-line">
        <span className="text-sm font-semibold text-ink-subtle">Carregando indicadores consolidados...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-ink flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-accent-ink" />
            <span>Painel Consolidado de Metas e Gestão</span>
          </h2>
          <p className="text-xs text-ink-muted">
            Competência: <strong className="text-ink">{competencia.nome}</strong> • Indicadores da Rede Municipal de Ubatuba
          </p>
        </div>
        <button
          onClick={onGoToAcompanhamento}
          className="self-start sm:self-auto px-3.5 py-1.5 text-xs font-semibold text-accent-ink bg-accent-soft hover:brightness-95 rounded-md transition border border-accent-ink/30"
        >
          Acessar Quadros de Produção →
        </button>
      </div>

      {/* KPI Cards (Section 10: Distinção clara entre profissionais distintos e vínculos!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Profissionais Distintos vs Vínculos */}
        <div className="bg-surface p-5 rounded-sm border border-line shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Corpo Profissional
            </span>
            <Users className="w-5 h-5 text-accent-ink" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-ink">
              {stats.profissionais_distintos}
            </div>
            <div className="text-xs text-ink-muted mt-1 flex items-center gap-1.5">
              <span className="font-semibold text-accent-ink">{stats.vinculos_ativos} vínculos</span>
              <span>alocados no mês</span>
            </div>
          </div>
          <div className="mt-3 text-[11px] text-ink-subtle border-t border-line pt-2">
            Profissionais distintos com vinculação ativa
          </div>
        </div>

        {/* Card 2: Metas Atingidas */}
        <div className="bg-surface p-5 rounded-sm border border-line shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Metas Atingidas
            </span>
            <CheckCircle2 className="w-5 h-5 text-success" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-success">
              {stats.metas_atingidas}
              <span className="text-sm font-semibold text-ink-subtle ml-1">
                / {stats.metas_com_quota}
              </span>
            </div>
            <div className="text-xs text-ink-muted mt-1">
              <strong className="text-success font-bold">{stats.taxa_atingimento}%</strong> de cumprimento integral
            </div>
          </div>
          <div className="mt-3 text-[11px] text-ink-subtle border-t border-line pt-2">
            {stats.metas_em_andamento} metas em andamento no mês
          </div>
        </div>

        {/* Card 3: Lançamentos Pendentes */}
        <div className="bg-surface p-5 rounded-sm border border-line shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Semanas sem Lançamento
            </span>
            <Clock className="w-5 h-5 text-warning" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-warning">
              {stats.total_lancamentos_pendentes}
            </div>
            <div className="text-xs text-ink-muted mt-1">
              Semanas aguardando digitação
            </div>
          </div>
          <div className="mt-3 text-[11px] text-ink-subtle border-t border-line pt-2">
            Não confundir com produção zero confirmada
          </div>
        </div>

        {/* Card 4: Atividades sem Quota */}
        <div className="bg-surface p-5 rounded-sm border border-line shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Demandas sem Quota Fixa
            </span>
            <Layers className="w-5 h-5 text-accent-ink" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-accent-ink">
              {stats.metas_sem_quota}
            </div>
            <div className="text-xs text-ink-muted mt-1">
              Atividades com registro livre de produção
            </div>
          </div>
          <div className="mt-3 text-[11px] text-ink-subtle border-t border-line pt-2">
            Demandas da unidade / ações qualitativas
          </div>
        </div>
      </div>

      {/* Production Breakdown by Comparable Activity (Section 10 of prompt) */}
      <div className="bg-surface rounded-sm p-5 border border-line shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-bold text-ink flex items-center gap-2">
            <Activity className="w-4 h-4 text-accent-ink" />
            <span>Produção Consolidada por Atividade Comparável</span>
          </h3>
          <p className="text-xs text-ink-muted">
            Regra do SUS/Contrato: Visitas, consultas e reuniões possuem naturezas e unidades distintas e não devem ser somadas em volume genérico.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border border-line rounded-md overflow-hidden">
            <thead className="bg-surface-sunken text-ink-muted font-semibold">
              <tr>
                <th className="p-3">Descrição da Atividade</th>
                <th className="p-3 text-center">Profissionais com a Atividade</th>
                <th className="p-3 text-center">Meta Total Mensal Pactuada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {stats.atividades.map((atv, idx) => (
                <tr key={idx} className="hover:bg-surface-sunken/50">
                  <td className="p-3 font-semibold text-ink">
                    {atv.descricao_atividade}
                  </td>
                  <td className="p-3 text-center font-bold text-ink">
                    {atv.total_profissionais_com_atividade}
                  </td>
                  <td className="p-3 text-center font-bold text-accent-ink font-mono text-sm">
                    {atv.meta_total_mensal > 0 ? atv.meta_total_mensal : 'Sem quota fixa'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
