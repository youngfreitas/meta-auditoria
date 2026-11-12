import React, { useState, useEffect } from 'react';
import { X, Check, Link2, AlertCircle, Sparkles } from 'lucide-react';
import { Competencia, Professional, Unit, Team, Cargo, User } from '../types';
import { api } from '../services/api';

interface VincularProfissionalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialProfessionalId?: string;
  initialCompetenciaId?: string;
  competencias: Competencia[];
  professionals: Professional[];
  units: Unit[];
  teams: Team[];
  cargos: Cargo[];
  currentUser: User | null;
  onSuccess: () => void;
}

export const VincularProfissionalModal: React.FC<VincularProfissionalModalProps> = ({
  isOpen,
  onClose,
  initialProfessionalId,
  initialCompetenciaId,
  competencias,
  professionals,
  units,
  teams,
  cargos,
  currentUser,
  onSuccess,
}) => {
  if (!isOpen) return null;

  const [selectedProfId, setSelectedProfId] = useState<string>(
    initialProfessionalId || professionals[0]?.id || ''
  );
  const [selectedCompId, setSelectedCompId] = useState<string>(
    initialCompetenciaId || competencias.find((c) => c.estado !== 'encerrada')?.id || competencias[0]?.id || ''
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string>(units[0]?.id || '');
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [selectedCargoId, setSelectedCargoId] = useState<string>(cargos[0]?.id || '');
  const [cargaHoraria, setCargaHoraria] = useState<number>(40);
  const [acsPopulacao, setAcsPopulacao] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filter teams by currently selected unit
  const unitTeams = teams.filter((t) => t.unit_id === selectedUnitId);

  // Check if selected cargo is ACS
  const selectedCargo = cargos.find((c) => c.id === selectedCargoId);
  const isAcs = selectedCargo?.is_acs === 1 || selectedCargo?.cbo === '515105' || selectedCargo?.cbo === '322255';

  // Reset team selection when unit changes if team doesn't belong to new unit
  useEffect(() => {
    if (unitTeams.length > 0) {
      setSelectedTeamId(unitTeams[0].id);
    } else {
      setSelectedTeamId('');
    }
  }, [selectedUnitId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProfId || !selectedCompId || !selectedUnitId || !selectedCargoId) {
      setError('Preencha todos os campos obrigatórios.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const cleanPop = acsPopulacao.trim() === '' ? null : Math.max(0, parseInt(acsPopulacao, 10));

      await api.createVinculo({
        competencia_id: selectedCompId,
        professional_id: selectedProfId,
        unit_id: selectedUnitId,
        team_id: selectedTeamId || null,
        cargo_id: selectedCargoId,
        carga_horaria: cargaHoraria,
        acs_populacao: isAcs ? cleanPop : null,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao criar vínculo');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Link2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Vincular Profissional à Unidade e Equipe
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Alocação de vínculo mensal no Contrato de Gestão 69/2025
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {error && (
            <div className="flex items-start gap-2 p-3 text-xs bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 rounded-lg border border-red-200 dark:border-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Profissional */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Profissional da Saúde *
            </label>
            <select
              value={selectedProfId}
              onChange={(e) => setSelectedProfId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome_completo} ({p.situacao})
                </option>
              ))}
            </select>
          </div>

          {/* Competência Mensal */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Competência Mensal de Aplicação *
            </label>
            <select
              value={selectedCompId}
              onChange={(e) => setSelectedCompId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {competencias
                .filter((c) => c.estado !== 'encerrada')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} ({c.estado === 'aberta' ? 'Aberta' : 'Em preparação'}) {c.contrato_titulo ? `• ${c.contrato_titulo}` : ''}
                  </option>
                ))}
            </select>
          </div>

          {/* Unidade de Saúde */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Unidade de Saúde (Estabelecimento) *
            </label>
            <select
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome} {u.cnes ? `(CNES: ${u.cnes})` : ''} • Lote {u.lote_numero}
                </option>
              ))}
            </select>
          </div>

          {/* Equipe */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Equipe da Unidade
            </label>
            <select
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
            >
              <option value="">Geral da Unidade (Sem equipe vinculada)</option>
              {unitTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome} ({t.tipo}) {t.ine ? `• INE: ${t.ine}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Cargo & Carga Horária */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Cargo / CBO *
              </label>
              <select
                value={selectedCargoId}
                onChange={(e) => setSelectedCargoId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                {cargos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} {c.cbo ? `(CBO: ${c.cbo})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Carga Horária Semanal
              </label>
              <select
                value={cargaHoraria}
                onChange={(e) => setCargaHoraria(parseInt(e.target.value, 10))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
              >
                <option value={40}>40 horas semanais</option>
                <option value={30}>30 horas semanais</option>
                <option value={20}>20 horas semanais</option>
              </select>
            </div>
          </div>

          {/* População Vinculada se for ACS */}
          {isAcs && (
            <div className="p-3 bg-teal-50/80 dark:bg-teal-950/40 rounded-xl border border-teal-200 dark:border-teal-800 space-y-1.5">
              <label className="block font-bold text-teal-900 dark:text-teal-200">
                População Vinculada ao ACS (Habitantes)
              </label>
              <input
                type="number"
                min="0"
                placeholder="Deixe em branco se não informada"
                value={acsPopulacao}
                onChange={(e) => setAcsPopulacao(e.target.value)}
                className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 rounded-lg font-bold text-slate-900 dark:text-white"
              />
              <p className="text-[11px] text-teal-700 dark:text-teal-400">
                Conforme diretrizes municipais, vazio é preservado como <em>não informado</em> (diferente de zero) e será exibido acima do nome do ACS.
              </p>
            </div>
          )}

          <div className="p-3 bg-blue-50/60 dark:bg-blue-950/30 rounded-xl border border-blue-200/60 dark:border-blue-800/40 text-[11px] text-blue-900 dark:text-blue-200 flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <span>
              Ao confirmar, o sistema criará a lotação mensal e instanciará automaticamente as atividades e metas de referência do modelo na competência selecionada.
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-sm transition disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{loading ? 'Vinculando...' : 'Confirmar Vínculo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
