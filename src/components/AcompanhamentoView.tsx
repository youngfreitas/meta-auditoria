import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Edit2,
  Users,
  ChevronRight,
  TrendingUp,
  RefreshCw,
  Sparkles,
  Link2,
} from 'lucide-react';
import {
  Competencia,
  UnidadeQuadro,
  ProfissionalQuadro,
  AtividadeCalculada,
  User,
  Contract,
  Professional,
  Unit,
  Team,
  Cargo,
  InconsistenciasResumo,
} from '../types';
import { api } from '../services/api';
import { AjusteMetaModal } from './AjusteMetaModal';
import { VincularProfissionalModal } from './VincularProfissionalModal';

interface AcompanhamentoViewProps {
  competencia: Competencia;
  competencias?: Competencia[];
  currentUser: User | null;
  contracts: Contract[];
  inconsistenciasResumo?: InconsistenciasResumo | null;
  onNavigateTab?: (tab: string, subtab?: string, filtro?: string) => void;
}

export const AcompanhamentoView: React.FC<AcompanhamentoViewProps> = ({
  competencia,
  competencias = [],
  currentUser,
  contracts,
  inconsistenciasResumo,
  onNavigateTab,
}) => {
  const [unidades, setUnidades] = useState<UnidadeQuadro[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingStatus, setSavingStatus] = useState<string | null>(null);

  // Vincular Modal State
  const [showVincularModal, setShowVincularModal] = useState<boolean>(false);
  const [auxData, setAuxData] = useState<{
    professionals: Professional[];
    units: Unit[];
    teams: Team[];
    cargos: Cargo[];
  }>({ professionals: [], units: [], teams: [], cargos: [] });

  // Filters
  const [selectedLote, setSelectedLote] = useState<string>('');
  const [selectedUnidade, setSelectedUnidade] = useState<string>('');
  const [selectedCargo, setSelectedCargo] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Mobile week selector (1, 2, 3, 4)
  const [mobileWeek, setMobileWeek] = useState<number>(1);

  // Editable ACS population state
  const [editingPopVinculoId, setEditingPopVinculoId] = useState<string | null>(null);
  const [popInputValue, setPopInputValue] = useState<string>('');

  // Target adjustment modal
  const [ajusteModalAtividade, setAjusteModalAtividade] = useState<{
    atividade: AtividadeCalculada;
    profissionalNome?: string;
  } | null>(null);

  // Cell production draft values { [key: `${vinculo_meta_id}_s${semana}`]: number | '' }
  const [draftProduction, setDraftProduction] = useState<Record<string, string>>({});

  const isEncerrada = competencia.estado === 'encerrada';
  // Sistema interno: todos os usuários podem visualizar, editar e alimentar o sistema
  const isReadOnly = isEncerrada;
  const isUnitEditable = (_unitId: string) => !isEncerrada;

  // Load dataset
  const fetchQuadro = async () => {
    try {
      setLoading(true);
      const res = await api.getQuadro(competencia.id, {
        lote_id: selectedLote || undefined,
        unidade_id: selectedUnidade || undefined,
        cargo_id: selectedCargo || undefined,
        search: searchTerm || undefined,
        user_perfil: currentUser?.perfil,
        authorized_units: currentUser?.unidades_autorizadas,
      });
      setUnidades(res.unidades);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuadro();
  }, [competencia.id, selectedLote, selectedUnidade, selectedCargo, searchTerm]);

  // Compute multi-vinculo mapping across all units so doctors/professionals with 2+ roles are highlighted
  const allVinculosForProf = useMemo(() => {
    const map: Record<string, { unitId: string; unitNome: string; cargoNome: string; cargaHoraria: number }[]> = {};
    for (const u of unidades) {
      for (const c of u.cargos) {
        for (const p of c.profissionais) {
          if (!map[p.professional_id]) map[p.professional_id] = [];
          map[p.professional_id].push({
            unitId: u.id,
            unitNome: u.nome,
            cargoNome: c.cargo_nome,
            cargaHoraria: p.carga_horaria,
          });
        }
      }
    }
    return map;
  }, [unidades]);

  // Production input handler with optimistic auto-save debounce
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleProductionChange = (
    vinculoMetaId: string,
    semana: number,
    value: string
  ) => {
    if (isReadOnly) return;

    const key = `${vinculoMetaId}_s${semana}`;
    setDraftProduction((prev) => ({ ...prev, [key]: value }));

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    setSavingStatus('Alterações pendentes...');

    saveTimeoutRef.current = setTimeout(async () => {
      try {
        setSavingStatus('Gravando...');
        const cleanVal = value.trim() === '' ? null : Math.max(0, parseInt(value, 10));

        await api.saveProducaoBatch(
          competencia.id,
          [{ vinculo_meta_id: vinculoMetaId, semana, quantidade: cleanVal }],
          { id: currentUser?.id || 'usr-admin', nome: currentUser?.nome || 'Usuário' }
        );

        setSavingStatus('Salvo!');
        setTimeout(() => setSavingStatus(null), 1500);

        // Refresh quadro to re-run domain balance redistribution across remaining weeks
        const res = await api.getQuadro(competencia.id, {
          lote_id: selectedLote || undefined,
          unidade_id: selectedUnidade || undefined,
          cargo_id: selectedCargo || undefined,
          search: searchTerm || undefined,
        });
        setUnidades(res.unidades);
      } catch (err: any) {
        setSavingStatus('Erro ao salvar');
        alert(err.message || 'Erro ao registrar produção');
      }
    }, 600);
  };

  // Paste handler for Excel/Spreadsheet paste into weekly production!
  const handlePaste = async (
    e: React.ClipboardEvent<HTMLInputElement>,
    vinculoMetaId: string,
    startSemana: number
  ) => {
    const clipboardData = e.clipboardData.getData('text');
    if (!clipboardData || !clipboardData.includes('\t')) return; // single cell paste or normal input

    e.preventDefault();
    const cells = clipboardData.trim().split(/\t|\n/).map((c) => c.trim()).filter(Boolean);
    const updates: { vinculo_meta_id: string; semana: number; quantidade: number | null }[] = [];

    cells.forEach((val, idx) => {
      const sem = startSemana + idx;
      if (sem <= 4) {
        const num = isNaN(Number(val)) ? null : Math.max(0, parseInt(val, 10));
        updates.push({ vinculo_meta_id: vinculoMetaId, semana: sem, quantidade: num });
      }
    });

    if (updates.length > 0) {
      try {
        setSavingStatus('Colando dados...');
        await api.saveProducaoBatch(competencia.id, updates, {
          id: currentUser?.id || 'usr-admin',
          nome: currentUser?.nome || 'Usuário',
        });
        setSavingStatus('Salvo!');
        setTimeout(() => setSavingStatus(null), 1500);
        fetchQuadro();
      } catch (err) {
        alert('Erro ao colar valores');
      }
    }
  };

  // ACS Population save handler
  const handleSavePopulacao = async (vinculoId: string) => {
    if (isReadOnly) return;
    try {
      setSavingStatus('Salvando população...');
      const cleanVal = popInputValue.trim() === '' ? null : Math.max(0, parseInt(popInputValue, 10));
      await api.saveAcsPopulacao(vinculoId, competencia.id, cleanVal, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setEditingPopVinculoId(null);
      setSavingStatus('Salvo!');
      setTimeout(() => setSavingStatus(null), 1500);
      fetchQuadro();
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar população vinculada');
    }
  };

  // Authorized target adjust handler
  const handleAjustarMetaConfirm = async (
    vinculoMetaId: string,
    novaMeta: number,
    motivo: string
  ) => {
    await api.ajustarMeta(vinculoMetaId, novaMeta, motivo, {
      id: currentUser?.id || 'usr-admin',
      nome: currentUser?.nome || 'Usuário',
    });
    fetchQuadro();
  };

  const handleOpenVincularModal = async () => {
    try {
      const [p, u, e, c] = await Promise.all([
        api.getProfissionais(),
        api.getUnidades(),
        api.getEquipes(),
        api.getCargos(),
      ]);
      setAuxData({ professionals: p, units: u, teams: e, cargos: c });
      setShowVincularModal(true);
    } catch (err) {
      console.error(err);
    }
  };

  // Collect available lotes and cargos for filter dropdowns
  const availableLots = useMemo(() => {
    const list: { id: string; num: string; area: string }[] = [];
    contracts.forEach((c) => {
      c.lots?.forEach((l) => list.push({ id: l.id, num: l.numero, area: l.area }));
    });
    return list;
  }, [contracts]);

  const availableCargos = useMemo(() => {
    const map = new Map<string, string>();
    unidades.forEach((u) => {
      u.cargos.forEach((c) => map.set(c.cargo_id, c.cargo_nome));
    });
    return Array.from(map.entries()).map(([id, nome]) => ({ id, nome }));
  }, [unidades]);

  return (
    <div className="space-y-6">
      {/* Top Filter & Status Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <span>Acompanhamento da Produção Mensal</span>
              {isEncerrada && (
                <span className="inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                  <Lock className="w-3.5 h-3.5" /> Modo Somente Leitura
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {competencia.nome} • Contrato 69/2025 • Rede Municipal de Saúde de Ubatuba
            </p>
          </div>

          {/* Save Status & Action Buttons */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {savingStatus && (
              <span className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 animate-pulse">
                <RefreshCw className="w-3 h-3 animate-spin" />
                {savingStatus}
              </span>
            )}
            {!isReadOnly && (
              <button
                onClick={handleOpenVincularModal}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>+ Vincular Profissional</span>
              </button>
            )}
            <button
              onClick={fetchQuadro}
              className="flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar
            </button>
          </div>
        </div>

        {/* Connected Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Lote */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Lote / Área
            </label>
            <select
              aria-label="Filtrar por Lote ou Área"
              value={selectedLote}
              onChange={(e) => setSelectedLote(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-slate-100"
            >
              <option value="">Todos os Lotes</option>
              {availableLots.map((l) => (
                <option key={l.id} value={l.id}>
                  Lote {l.num} - {l.area}
                </option>
              ))}
            </select>
          </div>

          {/* Unidade */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Unidade de Saúde
            </label>
            <select
              aria-label="Filtrar por Unidade de Saúde"
              value={selectedUnidade}
              onChange={(e) => setSelectedUnidade(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-slate-100"
            >
              <option value="">Todas as Unidades</option>
              {unidades.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nome} {u.cnes ? `(CNES: ${u.cnes})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Cargo */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Cargo / CBO
            </label>
            <select
              aria-label="Filtrar por Cargo ou CBO"
              value={selectedCargo}
              onChange={(e) => setSelectedCargo(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-slate-100"
            >
              <option value="">Todos os Cargos</option>
              {availableCargos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Busca por texto */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              Buscar Profissional / Equipe
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Ex: Luciana, Carlos, ESF..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-slate-100"
              />
            </div>
          </div>
        </div>

        {/* Inconsistencies Alert Banner */}
        {inconsistenciasResumo && inconsistenciasResumo.total > 0 && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              inconsistenciasResumo.criticas > 0
                ? 'bg-red-50/90 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200'
                : 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className={`w-4 h-4 shrink-0 ${inconsistenciasResumo.criticas > 0 ? 'text-red-600' : 'text-amber-600'}`} />
              <div>
                <span className="font-bold">
                  {inconsistenciasResumo.total} inconsistência(s) detectada(s) nesta competência
                </span>
                {inconsistenciasResumo.criticas > 0 && (
                  <span className="ml-1 text-[11px] font-semibold text-red-700 dark:text-red-300">
                    ({inconsistenciasResumo.criticas} de risco crítico para faturamento/RH)
                  </span>
                )}
                <span className="text-slate-500 dark:text-slate-400 hidden sm:inline ml-1.5">
                  • Vínculos, metas contratuais, equipes ou contratos com pendências.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab?.('inconsistencias')}
              className={`shrink-0 px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                inconsistenciasResumo.criticas > 0
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-amber-600 hover:bg-amber-700 text-white'
              }`}
            >
              <span>Ver Diagnóstico & Corrigir</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Informative Guidance Banner on Redistribution */}
        <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 rounded-xl border border-blue-200/60 dark:border-blue-900/40 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold">Regra de Redistribuição Automática Ativa:</span> Ao lançar a produção de uma semana, o saldo não produzido é recalculado e redistribuído em teto pelas semanas restantes. Metas futuras são projeções dinâmicas e semanas sem lançamento não são consideradas produção zero confirmada.
          </div>
        </div>
      </div>

      {/* Main Monitoring Sections: Unidade -> Cargo -> Profissional */}
      {loading ? (
        <div className="flex flex-col items-center justify-center p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-400">
          <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mb-2" />
          <span className="text-sm font-medium">Carregando quadros de produção...</span>
        </div>
      ) : unidades.length === 0 ? (
        <div className="text-center p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">Nenhum registro encontrado</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Verifique os filtros selecionados ou cadastre novos profissionais e equipes.
          </p>
        </div>
      ) : (
        unidades.map((unidade) => (
          <div
            key={unidade.id}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
          >
            {/* Unidade Header */}
            <div className="px-5 py-4 bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-sm">
                  {unidade.nome.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    {unidade.nome}
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                      • Lote {unidade.lote_numero} ({unidade.lote_area})
                    </span>
                  </h3>
                  <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>CNES: <strong className="font-mono text-slate-700 dark:text-slate-300">{unidade.cnes || 'Não informado'}</strong></span>
                    <span>•</span>
                    <span>Tipo: {unidade.tipo_servico}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Metas da Equipe (Reunião mensal, matriciamento eMulti - Cadastradas uma única vez por equipe) */}
            {unidade.metas_equipe && unidade.metas_equipe.length > 0 && (
              <div className="p-4 bg-amber-50/40 dark:bg-amber-950/20 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Metas Coletivas da Equipe (Cadastradas uma única vez por equipe)
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-amber-200 dark:border-amber-900/60 rounded-xl overflow-hidden">
                    <thead className="bg-amber-100/60 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 font-semibold">
                      <tr>
                        <th className="p-2.5">Equipe</th>
                        <th className="p-2.5">Atividade de Equipe</th>
                        <th className="p-2.5 text-center">Periodicidade</th>
                        <th className="p-2.5 text-center">Meta Mensal</th>
                        <th className="p-2.5 text-center">Meta S1</th>
                        <th className="p-2.5 text-center">Prod S1</th>
                        <th className="p-2.5 text-center">Meta S2</th>
                        <th className="p-2.5 text-center">Prod S2</th>
                        <th className="p-2.5 text-center">Meta S3</th>
                        <th className="p-2.5 text-center">Prod S3</th>
                        <th className="p-2.5 text-center">Meta S4</th>
                        <th className="p-2.5 text-center">Prod S4</th>
                        <th className="p-2.5 text-center font-bold">Total Mês</th>
                        <th className="p-2.5 text-center font-bold">Falta</th>
                        <th className="p-2.5 text-center font-bold">Cumprimento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100 dark:divide-amber-950/40 bg-white dark:bg-slate-900">
                      {unidade.metas_equipe.map((tm) => (
                        <tr key={tm.id} className="hover:bg-amber-50/30 dark:hover:bg-amber-950/20">
                          <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200">
                            {(tm as any).equipe_nome}
                          </td>
                          <td className="p-2.5 font-medium text-slate-900 dark:text-white">
                            {tm.descricao_atividade}
                          </td>
                          <td className="p-2.5 text-center capitalize text-slate-600 dark:text-slate-400">
                            {tm.periodicidade}
                          </td>
                          <td className="p-2.5 text-center font-bold text-blue-600 dark:text-blue-400">
                            {tm.meta_mensal}
                          </td>
                          {/* S1 */}
                          <td className="p-2 text-center text-slate-500 font-medium">{tm.metaS1}</td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              min="0"
                              disabled={!isUnitEditable(unidade.id)}
                              value={draftProduction[`${tm.id}_s1`] ?? (tm.producaoS1 ?? '')}
                              onChange={(e) => handleProductionChange(tm.id, 1, e.target.value)}
                              className="w-14 text-center py-1 text-xs font-bold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
                            />
                          </td>
                          {/* S2 */}
                          <td className="p-2 text-center text-slate-500 font-medium">{tm.metaS2}</td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              min="0"
                              disabled={!isUnitEditable(unidade.id)}
                              value={draftProduction[`${tm.id}_s2`] ?? (tm.producaoS2 ?? '')}
                              onChange={(e) => handleProductionChange(tm.id, 2, e.target.value)}
                              className="w-14 text-center py-1 text-xs font-bold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
                            />
                          </td>
                          {/* S3 */}
                          <td className="p-2 text-center text-slate-500 font-medium">{tm.metaS3}</td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              min="0"
                              disabled={!isUnitEditable(unidade.id)}
                              value={draftProduction[`${tm.id}_s3`] ?? (tm.producaoS3 ?? '')}
                              onChange={(e) => handleProductionChange(tm.id, 3, e.target.value)}
                              className="w-14 text-center py-1 text-xs font-bold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
                            />
                          </td>
                          {/* S4 */}
                          <td className="p-2 text-center text-slate-500 font-medium">{tm.metaS4}</td>
                          <td className="p-2 text-center">
                            <input
                              type="number"
                              min="0"
                              disabled={!isUnitEditable(unidade.id)}
                              value={draftProduction[`${tm.id}_s4`] ?? (tm.producaoS4 ?? '')}
                              onChange={(e) => handleProductionChange(tm.id, 4, e.target.value)}
                              className="w-14 text-center py-1 text-xs font-bold rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 disabled:opacity-60"
                            />
                          </td>
                          <td className="p-2.5 text-center font-bold text-slate-900 dark:text-white">
                            {tm.producaoMensal}
                          </td>
                          <td className="p-2.5 text-center font-bold text-amber-600 dark:text-amber-400">
                            {tm.faltaCumprir}
                          </td>
                          <td className="p-2.5 text-center font-bold">
                            {tm.cumprimentoPercentual !== null ? `${Math.round(tm.cumprimentoPercentual)}%` : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Cargos & Professionals */}
            <div className="p-4 space-y-6">
              {unidade.cargos.map((cargo) => (
                <div key={cargo.cargo_id} className="space-y-4">
                  {/* Cargo Header */}
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600 dark:bg-blue-400"></span>
                      <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                        {cargo.cargo_nome}
                      </h4>
                      {cargo.cargo_cbo && (
                        <span className="text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded">
                          CBO {cargo.cargo_cbo}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-400 font-medium">
                      {cargo.profissionais.length} {cargo.profissionais.length === 1 ? 'profissional' : 'profissionais'}
                    </span>
                  </div>

                  {/* Individual Professional Cards */}
                  <div className="space-y-4">
                    {cargo.profissionais.map((prof) => (
                      <div
                        key={prof.vinculo_id}
                        className="bg-slate-50/50 dark:bg-slate-800/40 rounded-xl p-4 border border-slate-200/80 dark:border-slate-700/60 shadow-xs space-y-3"
                      >
                        {/* Section 4: POPULAÇÃO VINCULADA DO ACS DEVE SER EXIBIDA ACIMA DO NOME DO ACS! */}
                        {prof.is_acs && (
                          <div className="flex items-center justify-between bg-teal-50/80 dark:bg-teal-950/40 px-3.5 py-2 rounded-xl border border-teal-200/70 dark:border-teal-800/60">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] uppercase tracking-wider font-bold text-teal-800 dark:text-teal-300">
                                População Vinculada:
                              </span>
                              {editingPopVinculoId === prof.vinculo_id ? (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="Não informada"
                                    value={popInputValue}
                                    onChange={(e) => setPopInputValue(e.target.value)}
                                    className="w-28 px-2 py-1 text-xs font-bold rounded bg-white dark:bg-slate-900 border border-teal-400 focus:outline-none"
                                    autoFocus
                                  />
                                  <button
                                    onClick={() => handleSavePopulacao(prof.vinculo_id)}
                                    className="px-2 py-1 bg-teal-600 text-white rounded text-xs font-semibold hover:bg-teal-700"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    onClick={() => setEditingPopVinculoId(null)}
                                    className="px-2 py-1 text-xs text-slate-500 hover:text-slate-700"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <span className="font-bold text-sm text-teal-950 dark:text-teal-100 flex items-center gap-1.5">
                                  {prof.acs_populacao !== null && prof.acs_populacao !== undefined
                                    ? `${prof.acs_populacao} habitantes`
                                    : <span className="text-slate-400 dark:text-slate-500 italic font-normal">Não informada</span>}
                                  {isUnitEditable(unidade.id) && (
                                    <button
                                      onClick={() => {
                                        setEditingPopVinculoId(prof.vinculo_id);
                                        setPopInputValue(prof.acs_populacao !== null && prof.acs_populacao !== undefined ? String(prof.acs_populacao) : '');
                                      }}
                                      title="Editar População Vinculada"
                                      className="p-1 text-teal-600 hover:text-teal-800 dark:text-teal-400"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-teal-700 dark:text-teal-400 hidden sm:inline">
                              Vínculo de ACS • Competência {competencia.nome}
                            </span>
                          </div>
                        )}

                        {/* Professional Identification Line */}
                        {(() => {
                          const otherVinculos = allVinculosForProf[prof.professional_id]?.filter(
                            (ov) => ov.unitNome !== unidade.nome || ov.cargoNome !== cargo.cargo_nome
                          );
                          return (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <h5 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                  {prof.nome_completo}
                                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                                    ({prof.carga_horaria}h semanais)
                                  </span>
                                </h5>
                                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  <span>Equipe: <strong className="font-semibold text-slate-700 dark:text-slate-300">{prof.equipe_nome || 'Geral'}</strong></span>
                                  {prof.equipe_ine && (
                                    <>
                                      <span>•</span>
                                      <span>INE: <strong className="font-mono text-slate-700 dark:text-slate-300">{prof.equipe_ine}</strong></span>
                                    </>
                                  )}
                                </div>
                              </div>

                              {otherVinculos && otherVinculos.length > 0 && (
                                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-indigo-800 dark:text-indigo-300 text-xs">
                                  <Link2 className="w-3.5 h-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                                  <span className="font-bold">Multi-Vínculo:</span>
                                  <span className="text-slate-600 dark:text-slate-300">
                                    Também atua em{' '}
                                    {otherVinculos.map((ov, idx) => (
                                      <button
                                        key={idx}
                                        onClick={() => setSelectedUnidade(ov.unitId)}
                                        className="font-bold underline text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 mr-1"
                                        title="Filtrar por esta unidade"
                                      >
                                        {ov.unitNome} ({ov.cargoNome} • {ov.cargaHoraria}h)
                                      </button>
                                    ))}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {prof.atividades.length === 0 ? (
                          <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-5 text-center space-y-3">
                            <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                              <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div className="space-y-1">
                              <h6 className="text-xs font-bold text-amber-900 dark:text-amber-200">
                                Sem metas pactuadas em Contrato ou Termos Aditivos
                              </h6>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 max-w-lg mx-auto">
                                Conforme diretriz institucional, <strong>não são geradas metas automáticas ou arbitrárias</strong> para cargos. Todas as metas devem ser formalmente pactuadas nos instrumentos do <strong>Contrato de Gestão (Plano de Trabalho, Termo de Referência, Apostilamentos ou Termos Aditivos)</strong>.
                              </p>
                              <p className="text-[10px] text-slate-400 dark:text-slate-500">
                                Vínculo: {prof.nome_completo} • Cargo: {cargo.cargo_nome} ({prof.carga_horaria}h)
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => onNavigateTab?.('contratos')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-xs transition"
                              >
                                <span>Verificar Contratos & Aditivos</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onNavigateTab?.('inconsistencias')}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 dark:bg-amber-900/50 dark:hover:bg-amber-800/60 dark:text-amber-200 rounded-xl text-xs font-semibold transition"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Ver Diagnóstico de Inconsistências</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {/* Desktop Table View (Exact 15 columns requested in Section 6) */}
                            <div className="hidden lg:block overflow-x-auto">
                              <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-xs">
                            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 font-semibold border-b border-slate-200 dark:border-slate-700">
                              <tr>
                                <th className="p-2.5 min-w-[200px]">Atividade</th>
                                <th className="p-2 text-center">Meta Ref.</th>
                                <th className="p-2 text-center">Period.</th>
                                <th className="p-2 text-center min-w-[90px]">Meta Mensal</th>
                                <th className="p-2 text-center bg-blue-50/50 dark:bg-blue-950/20">Meta S1</th>
                                <th className="p-2 text-center bg-blue-50/50 dark:bg-blue-950/20 min-w-[65px]">Prod S1</th>
                                <th className="p-2 text-center bg-indigo-50/50 dark:bg-indigo-950/20">Meta S2</th>
                                <th className="p-2 text-center bg-indigo-50/50 dark:bg-indigo-950/20 min-w-[65px]">Prod S2</th>
                                <th className="p-2 text-center bg-blue-50/50 dark:bg-blue-950/20">Meta S3</th>
                                <th className="p-2 text-center bg-blue-50/50 dark:bg-blue-950/20 min-w-[65px]">Prod S3</th>
                                <th className="p-2 text-center bg-indigo-50/50 dark:bg-indigo-950/20">Meta S4</th>
                                <th className="p-2 text-center bg-indigo-50/50 dark:bg-indigo-950/20 min-w-[65px]">Prod S4</th>
                                <th className="p-2 text-center font-bold bg-slate-200/60 dark:bg-slate-800 min-w-[75px]">Prod. Mensal</th>
                                <th className="p-2 text-center font-bold min-w-[75px]">Falta Cumprir</th>
                                <th className="p-2 text-center font-bold min-w-[120px]">Cumprimento</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                              {prof.atividades.map((atv) => {
                                const isSummary = atv.is_total_resumo === 1;
                                return (
                                  <tr
                                    key={atv.id}
                                    className={`transition-colors ${
                                      isSummary
                                        ? 'bg-slate-100/70 dark:bg-slate-800/50 font-bold'
                                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                                    }`}
                                  >
                                    <td className="p-2.5 text-slate-900 dark:text-slate-100">
                                      <div className="flex items-center gap-1.5">
                                        <span>{atv.descricao_atividade}</span>
                                        {isSummary && (
                                          <span className="text-[10px] font-normal uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                            Resumo
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="p-2 text-center text-slate-600 dark:text-slate-400">
                                      {atv.quantidade_referencia ?? '-'}
                                    </td>
                                    <td className="p-2 text-center capitalize text-slate-500 dark:text-slate-400">
                                      {atv.periodicidade}
                                    </td>
                                    <td className="p-2 text-center font-bold text-blue-600 dark:text-blue-400">
                                      <div className="flex items-center justify-center gap-1">
                                        <span>{atv.meta_mensal}</span>
                                        {!isReadOnly && !isSummary && (
                                          <button
                                            onClick={() => setAjusteModalAtividade({ atividade: atv, profissionalNome: prof.nome_completo })}
                                            title="Ajustar meta mensal com justificativa"
                                            className="p-0.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                                          >
                                            <Edit2 className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    </td>

                                    {/* S1 */}
                                    <td className="p-2 text-center text-slate-500 dark:text-slate-400 font-medium bg-blue-50/30 dark:bg-blue-950/10">
                                      {atv.metaS1}
                                    </td>
                                    <td className="p-1.5 text-center bg-blue-50/30 dark:bg-blue-950/10">
                                      {isSummary ? (
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">{atv.producaoS1 ?? '-'}</span>
                                      ) : (
                                        <input
                                          type="number"
                                          min="0"
                                          disabled={!isUnitEditable(unidade.id)}
                                          value={draftProduction[`${atv.id}_s1`] ?? (atv.producaoS1 ?? '')}
                                          onChange={(e) => handleProductionChange(atv.id, 1, e.target.value)}
                                          onPaste={(e) => handlePaste(e, atv.id, 1)}
                                          placeholder="-"
                                          className="w-14 text-center py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-50"
                                        />
                                      )}
                                    </td>

                                    {/* S2 */}
                                    <td className="p-2 text-center text-slate-500 dark:text-slate-400 font-medium bg-indigo-50/30 dark:bg-indigo-950/10">
                                      {atv.metaS2}
                                    </td>
                                    <td className="p-1.5 text-center bg-indigo-50/30 dark:bg-indigo-950/10">
                                      {isSummary ? (
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">{atv.producaoS2 ?? '-'}</span>
                                      ) : (
                                        <input
                                          type="number"
                                          min="0"
                                          disabled={!isUnitEditable(unidade.id)}
                                          value={draftProduction[`${atv.id}_s2`] ?? (atv.producaoS2 ?? '')}
                                          onChange={(e) => handleProductionChange(atv.id, 2, e.target.value)}
                                          onPaste={(e) => handlePaste(e, atv.id, 2)}
                                          placeholder="-"
                                          className="w-14 text-center py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-50"
                                        />
                                      )}
                                    </td>

                                    {/* S3 */}
                                    <td className="p-2 text-center text-slate-500 dark:text-slate-400 font-medium bg-blue-50/30 dark:bg-blue-950/10">
                                      {atv.metaS3}
                                    </td>
                                    <td className="p-1.5 text-center bg-blue-50/30 dark:bg-blue-950/10">
                                      {isSummary ? (
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">{atv.producaoS3 ?? '-'}</span>
                                      ) : (
                                        <input
                                          type="number"
                                          min="0"
                                          disabled={!isUnitEditable(unidade.id)}
                                          value={draftProduction[`${atv.id}_s3`] ?? (atv.producaoS3 ?? '')}
                                          onChange={(e) => handleProductionChange(atv.id, 3, e.target.value)}
                                          onPaste={(e) => handlePaste(e, atv.id, 3)}
                                          placeholder="-"
                                          className="w-14 text-center py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-50"
                                        />
                                      )}
                                    </td>

                                    {/* S4 */}
                                    <td className="p-2 text-center text-slate-500 dark:text-slate-400 font-medium bg-indigo-50/30 dark:bg-indigo-950/10">
                                      {atv.metaS4}
                                    </td>
                                    <td className="p-1.5 text-center bg-indigo-50/30 dark:bg-indigo-950/10">
                                      {isSummary ? (
                                        <span className="font-semibold text-slate-700 dark:text-slate-300">{atv.producaoS4 ?? '-'}</span>
                                      ) : (
                                        <input
                                          type="number"
                                          min="0"
                                          disabled={!isUnitEditable(unidade.id)}
                                          value={draftProduction[`${atv.id}_s4`] ?? (atv.producaoS4 ?? '')}
                                          onChange={(e) => handleProductionChange(atv.id, 4, e.target.value)}
                                          onPaste={(e) => handlePaste(e, atv.id, 4)}
                                          placeholder="-"
                                          className="w-14 text-center py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none disabled:opacity-50"
                                        />
                                      )}
                                    </td>

                                    {/* Produção Mensal (Soma apenas das informadas) */}
                                    <td className="p-2 text-center font-bold text-slate-900 dark:text-white bg-slate-100/70 dark:bg-slate-800/60">
                                      {atv.producaoMensal}
                                    </td>

                                    {/* Falta cumprir */}
                                    <td className="p-2 text-center font-bold text-amber-600 dark:text-amber-400">
                                      {atv.faltaCumprir}
                                    </td>

                                    {/* Cumprimento (%) com barra e indicação de excedente */}
                                    <td className="p-2 text-center">
                                      {atv.cumprimentoPercentual !== null ? (
                                        <div className="flex flex-col gap-1 items-center">
                                          <div className="flex items-center gap-1.5 text-xs font-bold">
                                            <span
                                              className={
                                                atv.cumprimentoPercentual >= 100
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : 'text-slate-700 dark:text-slate-300'
                                              }
                                            >
                                              {Math.round(atv.cumprimentoPercentual)}%
                                            </span>
                                            {atv.excedente > 0 && (
                                              <span className="text-[10px] text-emerald-600 font-semibold">
                                                (+{atv.excedente})
                                              </span>
                                            )}
                                          </div>
                                          <div className="w-20 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                                            <div
                                              className={`h-full rounded-full transition-all ${
                                                atv.cumprimentoPercentual >= 100
                                                  ? 'bg-emerald-500'
                                                  : atv.cumprimentoPercentual >= 50
                                                  ? 'bg-blue-500'
                                                  : 'bg-amber-500'
                                              }`}
                                              style={{ width: `${Math.min(atv.cumprimentoPercentual, 100)}%` }}
                                            />
                                          </div>
                                        </div>
                                      ) : (
                                        <span className="text-slate-400 text-xs">-</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Compact Card View with Week Tabs (Section 9) */}
                        <div className="block lg:hidden space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-2">
                            <span className="text-xs font-bold text-slate-500">Selecionar Semana:</span>
                            <div className="flex space-x-1">
                              {[1, 2, 3, 4].map((s) => (
                                <button
                                  key={s}
                                  onClick={() => setMobileWeek(s)}
                                  className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                                    mobileWeek === s
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  S{s}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2">
                            {prof.atividades.map((atv) => {
                              const metaProj =
                                mobileWeek === 1
                                  ? atv.metaS1
                                  : mobileWeek === 2
                                  ? atv.metaS2
                                  : mobileWeek === 3
                                  ? atv.metaS3
                                  : atv.metaS4;
                              const prodVal =
                                mobileWeek === 1
                                  ? atv.producaoS1
                                  : mobileWeek === 2
                                  ? atv.producaoS2
                                  : mobileWeek === 3
                                  ? atv.producaoS3
                                  : atv.producaoS4;

                              return (
                                <div
                                  key={atv.id}
                                  className="p-2.5 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                                >
                                  <div className="flex-1">
                                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                                      {atv.descricao_atividade}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      Meta S{mobileWeek}: <span className="font-semibold text-blue-600">{metaProj}</span> • Mês: {atv.producaoMensal}/{atv.meta_mensal}
                                    </div>
                                  </div>
                                  <div className="w-16">
                                    <input
                                      type="number"
                                      min="0"
                                      disabled={isReadOnly || atv.is_total_resumo === 1}
                                      value={draftProduction[`${atv.id}_s${mobileWeek}`] ?? (prodVal ?? '')}
                                      onChange={(e) => handleProductionChange(atv.id, mobileWeek, e.target.value)}
                                      placeholder="-"
                                      className="w-full text-center py-1.5 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                        </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      {/* Target Adjustment Modal */}
      {ajusteModalAtividade && (
        <AjusteMetaModal
          atividade={ajusteModalAtividade.atividade}
          profissionalNome={ajusteModalAtividade.profissionalNome}
          onClose={() => setAjusteModalAtividade(null)}
          onConfirm={handleAjustarMetaConfirm}
        />
      )}

      {/* Vincular Profissional Modal */}
      {showVincularModal && (
        <VincularProfissionalModal
          isOpen={showVincularModal}
          onClose={() => setShowVincularModal(false)}
          initialCompetenciaId={competencia.id}
          competencias={competencias.length > 0 ? competencias : [competencia]}
          professionals={auxData.professionals}
          units={auxData.units}
          teams={auxData.teams}
          cargos={auxData.cargos}
          currentUser={currentUser}
          onSuccess={() => {
            setSavingStatus('Profissional vinculado com sucesso!');
            setTimeout(() => setSavingStatus(null), 3000);
            fetchQuadro();
          }}
        />
      )}
    </div>
  );
};
