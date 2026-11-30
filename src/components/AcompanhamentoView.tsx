import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Building2,
  ChevronDown,
  Download,
  Info,
  Search,
  AlertTriangle,
  Lock,
  Edit2,
  Users,
  ChevronRight,
  RefreshCw,
  Link2,
} from 'lucide-react';
import {
  Competencia,
  UnidadeQuadro,
  AtividadeCalculada,
  User,
  Contract,
  ContractLot,
  Professional,
  Equipe,
  Unit,
  Cargo,
  InconsistenciasResumo,
} from '../types';
import { api } from '../services/api';
import { Badge, Button, IconButton, Input, Select } from '../ui';
import { ProductionActivity } from './ProductionActivity';
import { AjusteMetaModal } from './AjusteMetaModal';
import { ProfissionalModal, type VinculoEdicao } from './ProfissionalModal';
import { UnidadesModal, CargosModal, EquipesModal } from './RedeModais';
import { ExportarProducaoModal } from './ExportarProducaoModal';
import { useAuth } from '../auth/AuthContext';

interface AcompanhamentoViewProps {
  competencia: Competencia;
  competencias?: Competencia[];
  currentUser: User | null;
  contracts: Contract[];
  /** Lote escolhido na navegação (contrato → lote → acompanhamento). */
  lote: ContractLot;
  inconsistenciasResumo?: InconsistenciasResumo | null;
  onNavigateTab?: (tab: string, subtab?: string, filtro?: string) => void;
}

type Lancamento = { vinculo_meta_id: string; semana: number; quantidade: number | null };

const valorLancamento = (value: string) => value.trim() === '' ? null : Math.max(0, parseInt(value, 10));

export const AcompanhamentoView: React.FC<AcompanhamentoViewProps> = ({
  competencia,
  competencias = [],
  currentUser,
  contracts,
  lote,
  inconsistenciasResumo,
  onNavigateTab,
}) => {
  const [unidades, setUnidades] = useState<UnidadeQuadro[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingStatus, setSavingStatus] = useState<string | null>(null);
  const [unidadesAbertas, setUnidadesAbertas] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (savingStatus !== 'Produção salva') return;
    const timeout = setTimeout(() => setSavingStatus(null), 2300);
    return () => clearTimeout(timeout);
  }, [savingStatus]);

  // Vincular Modal State
  const { pode } = useAuth();
  const podeRede = pode('cadastro.rede') && !(competencia.estado === 'encerrada');
  const contratoAtual = contracts.find((c) => c.id === competencia.contrato_id) ?? null;
  const [profModal, setProfModal] = useState<{ edicao?: VinculoEdicao } | null>(null);
  const [showUnidades, setShowUnidades] = useState(false);
  const [showEquipes, setShowEquipes] = useState<{ unidadeId?: string } | null>(null);
  const [showCargos, setShowCargos] = useState(false);
  const [showExportar, setShowExportar] = useState(false);
  const [auxData, setAuxData] = useState<{
    professionals: Professional[];
    units: Unit[];
    cargos: Cargo[];
    equipes: Equipe[];
  }>({ professionals: [], units: [], cargos: [], equipes: [] });

  // Filters
  const selectedLote = lote.id;
  const [selectedUnidade, setSelectedUnidade] = useState<string>('');
  const [opcoesUnidades, setOpcoesUnidades] = useState<{ id: string; nome: string; cnes?: string | null }[]>([]);
  const [opcoesCargos, setOpcoesCargos] = useState<{ id: string; nome: string }[]>([]);
  const [selectedCargo, setSelectedCargo] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Datas da competência exibidas em cada atividade
  const [semanas, setSemanas] = useState<{ numero: number; data_inicio: string; data_fim: string }[]>([]);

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
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');

  const filtros = useRef({ lote_id: selectedLote, unidade_id: selectedUnidade, cargo_id: selectedCargo, search: searchTerm });
  filtros.current = { lote_id: selectedLote, unidade_id: selectedUnidade, cargo_id: selectedCargo, search: searchTerm };
  const ultimaConsulta = useRef(0);

  const fetchQuadro = async (mostrarCarregamento = true) => {
    const consulta = ++ultimaConsulta.current;
    if (mostrarCarregamento) setLoading(true);
    setLoadError('');
    try {
      const res = await api.getQuadro(competencia.id, filtros.current);
      if (consulta !== ultimaConsulta.current) return;
      setUnidades(res.unidades);
      setSemanas(res.semanas);
      if (!filtros.current.unidade_id && !filtros.current.cargo_id && !filtros.current.search) setOpcoesUnidades(res.unidades);
      if (!filtros.current.cargo_id && !filtros.current.search) {
        setOpcoesCargos([...new Map(res.unidades.flatMap((u) => u.cargos.map((c) =>
          [c.cargo_id, { id: c.cargo_id, nome: c.cargo_nome }] as const))).values()]);
      }
    } catch (err) {
      if (consulta === ultimaConsulta.current) setLoadError(err instanceof Error ? err.message : 'Não foi possível carregar a produção.');
    } finally {
      if (consulta === ultimaConsulta.current) setLoading(false);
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

  const pendentes = useRef(new Map<string, Lancamento>());
  const gravando = useRef(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function gravarProducao() {
    if (gravando.current || !pendentes.current.size) return;
    const loteDeAlteracoes = new Map(pendentes.current);
    gravando.current = true;
    setSaveError('');
    setSavingStatus('Salvando produção…');
    try {
      await api.saveProducaoBatch(competencia.id, [...loteDeAlteracoes.values()], {
        id: currentUser?.id || 'usr-admin', nome: currentUser?.nome || 'Usuário',
      });
      const concluidas: string[] = [];
      for (const [key, item] of loteDeAlteracoes) {
        if (pendentes.current.get(key) !== item) continue;
        pendentes.current.delete(key);
        concluidas.push(key);
      }
      await fetchQuadro(false);
      setDraftProduction((prev) => {
        const novos = { ...prev };
        for (const key of concluidas) {
          if (!pendentes.current.has(key)) delete novos[key];
        }
        return novos;
      });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Não foi possível salvar a produção.');
      setSavingStatus(null);
      return;
    } finally {
      gravando.current = false;
    }
    if (pendentes.current.size) {
      void gravarProducao();
    } else {
      setSavingStatus('Produção salva');
    }
  }

  const atualizarRascunho = (vinculoMetaId: string, valores: { semana: number; value: string }[]) => {
    if (isReadOnly) return;
    const draft: Record<string, string> = {};
    for (const { semana, value } of valores) {
      const key = `${vinculoMetaId}_s${semana}`;
      draft[key] = value;
      pendentes.current.set(key, { vinculo_meta_id: vinculoMetaId, semana, quantidade: valorLancamento(value) });
    }
    setDraftProduction((prev) => ({ ...prev, ...draft }));
    setSavingStatus('Alterações pendentes…');
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => { void gravarProducao(); }, 450);
  };

  const handleProductionChange = (id: string, semana: number, value: string) => {
    atualizarRascunho(id, [{ semana, value }]);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>, id: string, numeros: number[]) => {
    const clipboard = e.clipboardData.getData('text');
    if (!clipboard.includes('\t')) return;
    e.preventDefault();
    const valores = clipboard.trimEnd().split(/\t|\r?\n/).slice(0, numeros.length);
    atualizarRascunho(id, valores.map((value, index) => ({
      semana: numeros[index],
      value: /^\d+$/.test(value.trim()) ? value.trim() : '',
    })));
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

  const abrirProfissionalModal = async (edicao?: VinculoEdicao) => {
    try {
      const [p, u, c] = await Promise.all([
        api.getProfissionais(),
        api.getUnidades(),
        api.getCargos(),
      ]);
      setAuxData({ professionals: p, units: u, cargos: c, equipes: await api.getEquipes() });
      setProfModal({ edicao });
    } catch (err) {
      console.error(err);
    }
  };

  const temFiltro = Boolean(selectedUnidade || selectedCargo || searchTerm);
  const vinculos = unidades.reduce((quantidade, unidade) =>
    quantidade + unidade.cargos.reduce((total, cargo) => total + cargo.profissionais.length, 0), 0);

  return (
    <div className="space-y-4">
      <div className="ma-production-actions" aria-label="Ações do acompanhamento">
        {podeRede ? <Button icon="plus" onClick={() => abrirProfissionalModal()}>Vincular profissional</Button> : null}
        <Button variant="secondary" icon={Download} onClick={() => setShowExportar(true)}>Exportar</Button>
        {podeRede && (
          <>
            <Button variant="secondary" icon={Building2} onClick={() => setShowUnidades(true)}>Unidades</Button>
            <Button variant="secondary" icon={Users} onClick={() => setShowEquipes({})}>Equipes</Button>
            <Button variant="secondary" icon="file-text" onClick={() => setShowCargos(true)}>Cargos</Button>
          </>
        )}
        <Button variant="ghost" icon={RefreshCw} onClick={() => fetchQuadro()}>Atualizar</Button>
        {isEncerrada ? <Badge icon={Lock}>Somente leitura</Badge> : null}
      </div>
      {inconsistenciasResumo && inconsistenciasResumo.total > 0 && (
        <div className="ma-card ma-card--dark ma-pendencias">
          <span className={`ma-count ${inconsistenciasResumo.criticas > 0 ? 'is-danger' : ''}`} aria-hidden="true">{inconsistenciasResumo.total}</span>
          <p><strong>{inconsistenciasResumo.total} pendências nesta competência</strong>{inconsistenciasResumo.criticas > 0 ? ` · ${inconsistenciasResumo.criticas} críticas` : ''}</p>
          <Button size="sm" variant="secondary" iconRight="chevron-right" onClick={() => onNavigateTab?.('inconsistencias')}>Revisar pendências</Button>
        </div>
      )}
      <div className="ma-card ma-filter-panel">
        <div className="ma-filter-panel__head">
          <h2>Localizar produção</h2>
          {temFiltro ? (
            <Button size="sm" variant="ghost" onClick={() => { setSelectedUnidade(''); setSelectedCargo(''); setSearchTerm(''); }}>Limpar filtros</Button>
          ) : null}
        </div>
        <div className="ma-filter-panel__fields">
          <Input label="Profissional ou cargo" icon={Search} type="search" value={searchTerm} placeholder="Digite um nome ou cargo" onChange={(e) => setSearchTerm(e.target.value)} />
          <Select label="Unidade de saúde" value={selectedUnidade} onChange={(e) => { setSelectedUnidade(e.target.value); setSelectedCargo(''); }}>
            <option value="">Todas as unidades</option>
            {opcoesUnidades.map((u) => <option key={u.id} value={u.id}>{u.nome}{u.cnes ? ` (CNES ${u.cnes})` : ''}</option>)}
          </Select>
          <Select label="Cargo ou CBO" value={selectedCargo} onChange={(e) => setSelectedCargo(e.target.value)}>
            <option value="">Todos os cargos</option>
            {opcoesCargos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </Select>
        </div>

      </div>
      <div className="ma-production-note">
        <Info size={16} />
        <p>Ao lançar a produção, o saldo da meta é redistribuído pelas semanas restantes. Campo em branco significa que a produção ainda não foi informada.</p>
      </div>
      {saveError ? (
        <div className="ma-save-status text-danger" role="alert">{saveError} <Button size="sm" variant="ghost" onClick={gravarProducao}>Tentar novamente</Button></div>
      ) : (
        <div role="status" className={savingStatus ? 'ma-save-status text-accent-ink' : 'sr-only'}>{savingStatus}</div>
      )}
      <div className="ma-results">
        <div>
          <h2>Produção por unidade</h2>
          {!loading && !loadError ? <p>{unidades.length} {unidades.length === 1 ? 'unidade' : 'unidades'} · {vinculos} {vinculos === 1 ? 'vínculo' : 'vínculos'}</p> : null}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center p-12 bg-surface rounded-lg border border-line text-ink-subtle">
          <RefreshCw className="w-8 h-8 animate-spin text-accent-ink mb-2" />
          <span className="text-sm font-medium">Carregando quadros de produção...</span>
        </div>
      ) : loadError ? (
        <div className="ma-card" role="alert">
          <p>{loadError}</p>
          <Button variant="secondary" onClick={() => fetchQuadro()}>Tentar novamente</Button>
        </div>
      ) : unidades.length === 0 ? (
        <div className="text-center p-12 bg-surface rounded-lg border border-line">
          <Users className="w-10 h-10 text-ink-subtle mx-auto mb-2" />
          <h3 className="text-sm font-bold text-ink">Nenhum registro encontrado</h3>
          <p className="text-xs text-ink-muted mt-1">
            Verifique os filtros selecionados ou cadastre novos profissionais.
          </p>
        </div>
      ) : (
        unidades.map((unidade, index) => {
          const aberta = unidadesAbertas[unidade.id] ?? (index === 0 || temFiltro);
          const total = unidade.cargos.reduce((soma, cargo) => soma + cargo.profissionais.length, 0);
          return (
          <details key={unidade.id} className="ma-unit" open={aberta}>
            <summary className="focus-ring" onClick={(event) => {
              event.preventDefault();
              setUnidadesAbertas((anteriores) => ({ ...anteriores, [unidade.id]: !aberta }));
            }}>
              <span className="ma-unit__icon"><Building2 size={20} aria-hidden="true" /></span>
              <span className="ma-unit__label">
                <strong>{unidade.nome}</strong>
                <small>{unidade.tipo_servico} · CNES {unidade.cnes || 'não informado'} · {total} {total === 1 ? 'vínculo' : 'vínculos'}</small>
              </span>
              <ChevronDown size={19} className="ma-unit__chevron" aria-hidden="true" />
            </summary>
            {aberta ? <div className="ma-unit__body">
              {unidade.cargos.map((cargo) => (
                <div key={cargo.cargo_id} className="space-y-4">
                  {/* Cargo Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-primary"></span>
                      <h4 className="text-sm font-bold text-ink">
                        {cargo.cargo_nome}
                      </h4>
                      {cargo.cargo_cbo && (
                        <span className="text-[11px] font-mono bg-surface-sunken text-ink-muted px-2 py-0.5 rounded">
                          CBO {cargo.cargo_cbo}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-ink-subtle font-medium">
                      {cargo.profissionais.length} {cargo.profissionais.length === 1 ? 'profissional' : 'profissionais'}
                    </span>
                  </div>

                  {/* Individual Professional Cards */}
                  <div className="space-y-4">
                    {cargo.profissionais.map((prof) => (
                      <div
                        key={prof.vinculo_id}
                        className="ma-professional"
                      >
                        {/* A população vinculada do ACS aparece acima do nome. */}
                        {prof.is_acs && (
                          <div className="ma-acs">
                            <span className="ma-acs__label">População vinculada</span>
                            {editingPopVinculoId === prof.vinculo_id ? (
                              <form className="ma-acs__form" onSubmit={(e) => { e.preventDefault(); handleSavePopulacao(prof.vinculo_id); }}>
                                <Input aria-label={`População vinculada de ${prof.nome_completo}`} type="number" min="0" placeholder="Não informada" value={popInputValue} onChange={(e) => setPopInputValue(e.target.value)} autoFocus />
                                <Button type="submit" size="sm">Salvar</Button>
                                <Button size="sm" variant="ghost" onClick={() => setEditingPopVinculoId(null)}>Cancelar</Button>
                              </form>
                            ) : (
                              <span className="ma-acs__value">
                                {prof.acs_populacao != null ? `${prof.acs_populacao} habitantes` : 'Não informada'}
                                {!isReadOnly && (
                                  <IconButton size="sm" icon={Edit2} label={`Editar população vinculada de ${prof.nome_completo}`}
                                    onClick={() => { setEditingPopVinculoId(prof.vinculo_id); setPopInputValue(prof.acs_populacao != null ? String(prof.acs_populacao) : ''); }} />
                                )}
                              </span>
                            )}
                          </div>
                        )}

                        {/* Professional Identification Line */}
                        {(() => {
                          const otherVinculos = allVinculosForProf[prof.professional_id]?.filter(
                            (ov) => ov.unitNome !== unidade.nome || ov.cargoNome !== cargo.cargo_nome
                          );
                          return (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h5 className="text-sm font-bold text-ink flex flex-wrap items-center gap-x-2 gap-y-1">
                                  {prof.nome_completo}
                                  <span className="text-xs font-normal text-ink-muted">
                                    ({prof.carga_horaria}h semanais)
                                  </span>
                                  {prof.equipe_nome ? (
                                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-accent-soft text-accent-ink">Equipe {prof.equipe_nome}</span>
                                  ) : null}
                                  {podeRede && (
                                    <Button size="sm" variant="ghost" onClick={() => abrirProfissionalModal({ vinculo_id: prof.vinculo_id, professional_id: prof.professional_id, nome: prof.nome_completo, unit_id: unidade.id, cargo_id: cargo.cargo_id, carga_horaria: prof.carga_horaria, acs_populacao: prof.acs_populacao, team_id: prof.team_id ?? null })}>Editar</Button>
                                  )}
                                </h5>
                              </div>

                              {otherVinculos && otherVinculos.length > 0 && (
                                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-accent-soft border border-accent-ink/30 text-accent-ink text-xs">
                                  <Link2 className="w-3.5 h-3.5 shrink-0 text-accent-ink" />
                                  <span className="font-bold">Multi-Vínculo:</span>
                                  <span className="text-ink-muted">
                                    Também atua em{' '}
                                    {otherVinculos.map((ov, idx) => (
                                      <button
                                        key={idx}
                                        onClick={() => setSelectedUnidade(ov.unitId)}
                                        className="font-bold underline text-accent-ink hover:text-accent-ink mr-1"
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
                          <div className="bg-warning-soft/70 border border-warning/80 rounded-lg p-5 text-center space-y-3">
                            <div className="w-10 h-10 rounded-full bg-warning-soft text-warning flex items-center justify-center mx-auto">
                              <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div className="space-y-1">
                              <h6 className="text-xs font-bold text-warning">
                                Sem metas pactuadas para este vínculo
                              </h6>
                              <p className="text-xs text-ink-muted max-w-lg mx-auto">Consulte as metas previstas no contrato e nos seus instrumentos.</p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                              <Button size="sm" variant="dark" iconRight="chevron-right" onClick={() => onNavigateTab?.('contratos')}>Ver contratos e aditivos</Button>
                              <Button size="sm" variant="secondary" icon="triangle-alert" onClick={() => onNavigateTab?.('inconsistencias')}>Ver inconsistências</Button>
                            </div>
                          </div>
                        ) : (
                          <div className="grid gap-2.5">
                            {prof.atividades.map((atividade) => (
                              <ProductionActivity
                                key={atividade.id}
                                atividade={atividade}
                                semanas={semanas}
                                draft={draftProduction}
                                somenteLeitura={isReadOnly}
                                onChange={handleProductionChange}
                                onPaste={handlePaste}
                                onAjustar={!isReadOnly && atividade.is_total_resumo !== 1 && pode('meta.ajustar')
                                  ? () => setAjusteModalAtividade({ atividade, profissionalNome: prof.nome_completo })
                                  : undefined}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div> : null}
          </details>
          );
        })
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
      {profModal && contratoAtual && (
        <ProfissionalModal
          competencia={competencia}
          contracts={contracts}
          unidades={auxData.units.filter((u) => u.lote_id === lote.id && u.situacao === 'ativo')}
          cargos={auxData.cargos}
          equipes={auxData.equipes}
          profissionais={auxData.professionals}
          unidadeInicial={selectedUnidade || undefined}
          edicao={profModal.edicao}
          onClose={() => setProfModal(null)}
          onSaved={(msg) => {
            setSavingStatus(msg);
            setTimeout(() => setSavingStatus(null), 3000);
            fetchQuadro();
          }}
        />
      )}
      {showExportar && (
        <ExportarProducaoModal
          competencias={competencias.filter((c) => c.contrato_id === competencia.contrato_id)}
          competenciaAtualId={competencia.id}
          loteId={lote.id}
          onClose={() => setShowExportar(false)}
        />
      )}
      {showUnidades && contratoAtual && (
        <UnidadesModal contrato={contratoAtual} lote={lote} contracts={contracts} onClose={() => setShowUnidades(false)} onChanged={fetchQuadro}
          onEquipes={(u) => { setShowUnidades(false); setShowEquipes({ unidadeId: u.id }); }} />
      )}
      {showEquipes && contratoAtual && (
        <EquipesModal contrato={contratoAtual} lote={lote} contracts={contracts} onClose={() => setShowEquipes(null)} onChanged={fetchQuadro}
          competencias={competencias.filter((c) => c.contrato_id === competencia.contrato_id)} competenciaId={competencia.id} unidadeInicial={showEquipes.unidadeId} />
      )}
      {showCargos && contratoAtual && (
        <CargosModal contrato={contratoAtual} lote={lote} contracts={contracts} onClose={() => setShowCargos(false)} onChanged={fetchQuadro} />
      )}
    </div>
  );
};

