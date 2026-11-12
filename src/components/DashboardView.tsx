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
      <div className="flex items-center justify-center p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
        <span className="text-sm font-semibold text-slate-400">Carregando indicadores consolidados...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Painel Consolidado de Metas e Gestão</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Competência: <strong className="text-slate-700 dark:text-slate-200">{competencia.nome}</strong> • Indicadores da Rede Municipal de Ubatuba
          </p>
        </div>
        <button
          onClick={onGoToAcompanhamento}
          className="self-start sm:self-auto px-3.5 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 rounded-xl transition border border-blue-200 dark:border-blue-800"
        >
          Acessar Quadros de Produção →
        </button>
      </div>

      {/* KPI Cards (Section 10: Distinção clara entre profissionais distintos e vínculos!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Profissionais Distintos vs Vínculos */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Corpo Profissional
            </span>
            <Users className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {stats.profissionais_distintos}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
              <span className="font-semibold text-blue-600 dark:text-blue-400">{stats.vinculos_ativos} vínculos</span>
              <span>alocados no mês</span>
            </div>
          </div>
          <div className="mt-3 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
            Profissionais distintos com vinculação ativa
          </div>
        </div>

        {/* Card 2: Metas Atingidas */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Metas Atingidas
            </span>
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {stats.metas_atingidas}
              <span className="text-sm font-semibold text-slate-400 dark:text-slate-500 ml-1">
                / {stats.metas_com_quota}
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              <strong className="text-emerald-600 font-bold">{stats.taxa_atingimento}%</strong> de cumprimento integral
            </div>
          </div>
          <div className="mt-3 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
            {stats.metas_em_andamento} metas em andamento no mês
          </div>
        </div>

        {/* Card 3: Lançamentos Pendentes */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Semanas sem Lançamento
            </span>
            <Clock className="w-5 h-5 text-amber-500" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {stats.total_lancamentos_pendentes}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Semanas aguardando digitação
            </div>
          </div>
          <div className="mt-3 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
            Não confundir com produção zero confirmada
          </div>
        </div>

        {/* Card 4: Atividades sem Quota */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Demandas sem Quota Fixa
            </span>
            <Layers className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black text-purple-600 dark:text-purple-400">
              {stats.metas_sem_quota}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Atividades com registro livre de produção
            </div>
          </div>
          <div className="mt-3 text-[11px] text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
            Demandas da unidade / ações qualitativas
          </div>
        </div>
      </div>

      {/* Production Breakdown by Comparable Activity (Section 10 of prompt) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>Produção Consolidada por Atividade Comparável</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Regra do SUS/Contrato: Visitas, consultas e reuniões possuem naturezas e unidades distintas e não devem ser somadas em volume genérico.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
            <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
              <tr>
                <th className="p-3">Descrição da Atividade</th>
                <th className="p-3 text-center">Profissionais com a Atividade</th>
                <th className="p-3 text-center">Meta Total Mensal Pactuada</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.atividades.map((atv, idx) => (
                <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                  <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                    {atv.descricao_atividade}
                  </td>
                  <td className="p-3 text-center font-bold text-slate-700 dark:text-slate-300">
                    {atv.total_profissionais_com_atividade}
                  </td>
                  <td className="p-3 text-center font-bold text-blue-600 dark:text-blue-400 font-mono text-sm">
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
