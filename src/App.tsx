/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Button, IconButton } from './ui/Button';
import { Icon } from './ui/Icon';
import { NovaCompetenciaModal } from './components/NovaCompetenciaModal';
import { EditarSemanasModal } from './components/EditarSemanasModal';
import { Header } from './components/Header';
import { Sidebar, type SidebarItem } from './ui/Sidebar';
import { ClipboardCheck, LayoutDashboard, FileText, TriangleAlert, FileSpreadsheet, ShieldCheck, Bell, Calendar, ChevronDown } from 'lucide-react';
import { AcompanhamentoView } from './components/AcompanhamentoView';
import { VisaoGeralView } from './components/VisaoGeralView';
import { ContratosView } from './components/ContratosView';
import { CompetenciaBar } from './components/CompetenciaBar';
import { SelecionarLote } from './components/SelecionarLote';
import { SelecionarContrato } from './components/SelecionarContrato';
import { ImportExportView } from './components/ImportExportView';
import { InconsistenciasView } from './components/InconsistenciasView';
import { Competencia, Contract, InconsistenciasResumo } from './types';
import { api } from './services/api';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { TrocarSenhaModal } from './components/TrocarSenhaModal';
import { AdminView } from './components/admin/AdminView';

// Tema aplicado antes do primeiro render (login também respeita o tema salvo).
try { document.documentElement.classList.toggle('dark', localStorage.getItem('theme') === 'dark'); } catch {}

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  );
}

function AuthGate() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="ma-page min-h-screen flex items-center justify-center" role="status" aria-live="polite">
        <p className="text-body text-ink-muted">Carregando…</p>
      </div>
    );
  }
  if (!user) return <LoginPage />;
  return <Shell />;
}

function lerSalvo(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function salvar(k: string, v: string | null) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} }

function Shell() {
  const { user: currentUser, pode } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('acompanhamento');
  const [activeSubtab, setActiveSubtab] = useState<string | undefined>(undefined);
  const [activeFiltro, setActiveFiltro] = useState<string | undefined>(undefined);
  const [competencias, setCompetencias] = useState<Competencia[]>([]);
  const [selectedCompetenciaId, setSelectedCompetenciaId] = useState<string>('2026-01');
  // Acompanhamento só carrega profissionais depois de escolher o contrato/convênio.
  const [selectedContratoId, setSelectedContratoIdRaw] = useState<string | null>(() => lerSalvo('ma_contrato'));
  const [selectedLoteId, setSelectedLoteIdRaw] = useState<string | null>(() => lerSalvo('ma_lote'));
  const setSelectedContratoId = (id: string | null) => {
    setSelectedContratoIdRaw(id); salvar('ma_contrato', id);
    if (id !== selectedContratoId) { setSelectedLoteIdRaw(null); salvar('ma_lote', null); }
  };
  const setSelectedLoteId = (id: string | null) => { setSelectedLoteIdRaw(id); salvar('ma_lote', id); };
  const [novaCompetencia, setNovaCompetencia] = useState(false);
  const [editarSemanas, setEditarSemanas] = useState(false);
  const [quadroKey, setQuadroKey] = useState(0);
  const [menuAberto, setMenuAberto] = useState<boolean>(false);
  const [showTrocarSenha, setShowTrocarSenha] = useState<boolean>(false);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [inconsistenciasResumo, setInconsistenciasResumo] = useState<InconsistenciasResumo | null>(null);
  const [inconsistenciasLoading, setInconsistenciasLoading] = useState<boolean>(false);

  // Dark mode state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  const fetchInconsistencias = async (compId: string) => {
    try {
      setInconsistenciasLoading(true);
      const data = await api.getInconsistencias(compId);
      setInconsistenciasResumo(data);
    } catch (err) {
      console.error('Erro ao buscar inconsistências:', err);
    } finally {
      setInconsistenciasLoading(false);
    }
  };

  // Initial load
  // silencioso: atualiza os dados sem desmontar a tela atual (preserva abas, filtros e mensagens)
  const loadInitialData = async (silencioso: unknown = false) => {
    const quieto = silencioso === true;
    try {
      if (!quieto) setLoading(true);
      const [comps, ctrs] = await Promise.all([api.getCompetencias(), api.getContratos()]);
      setCompetencias(comps);
      setContracts(ctrs);

      const activeCompId = selectedCompetenciaId || (comps.length > 0 ? comps[0].id : '');
      if (comps.length > 0 && !selectedCompetenciaId) {
        setSelectedCompetenciaId(comps[0].id);
      }
      if (activeCompId) {
        fetchInconsistencias(activeCompId);
      }
    } catch (err) {
      console.error('Erro ao carregar dados iniciais:', err);
    } finally {
      if (!quieto) setLoading(false);
    }
  };

  const atualizarDados = () => loadInitialData(true);

  useEffect(() => {
    if (selectedCompetenciaId) {
      fetchInconsistencias(selectedCompetenciaId);
    }
  }, [selectedCompetenciaId]);

  const handleNavigateTab = (tab: string, subtab?: string, filtro?: string) => {
    // O cadastro da rede vive dentro do Acompanhamento (Unidades, Cargos e + Profissional).
    if (tab === 'cadastros') tab = 'acompanhamento';
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
    setActiveSubtab(subtab);
    setActiveFiltro(filtro);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // A competência sempre pertence ao contrato do contexto.
  useEffect(() => {
    if (!competencias.length) return;
    const atual = competencias.find((c) => c.id === selectedCompetenciaId);
    const doContrato = competencias.filter((c) => c.contrato_id === selectedContratoId);
    const lista = doContrato.length ? doContrato : competencias;
    if (atual && lista.includes(atual)) return;
    setSelectedCompetenciaId((lista.find((c) => c.estado === 'aberta') || lista[0]).id);
  }, [competencias, selectedContratoId]);

  const selectedCompetencia = competencias.find((c) => c.id === selectedCompetenciaId) || competencias[0];
  const selectedContrato = contracts.find((c) => c.id === selectedContratoId) || null;
  const selectedLote = selectedContrato?.lots?.find((l) => l.id === selectedLoteId) || null;
  const competenciasDoContrato = competencias.filter((c) => c.contrato_id === selectedContratoId);

  const escolherContrato = (c: Contract) => {
    const doContrato = competencias.filter((x) => x.contrato_id === c.id);
    const atual = doContrato.find((x) => x.id === selectedCompetenciaId)
      || doContrato.find((x) => x.estado === 'aberta') || doContrato[0];
    if (atual) setSelectedCompetenciaId(atual.id);
    setSelectedContratoId(c.id);
  };

  const itensMenu: SidebarItem[] = [
    { id: 'dashboard', label: 'Visão geral', icon: LayoutDashboard },
    { id: 'acompanhamento', label: 'Acompanhamento', icon: ClipboardCheck },
    { id: 'contratos', label: 'Contratos e convênios', icon: FileText },
    { id: 'inconsistencias', label: 'Inconsistências e alertas', icon: TriangleAlert,
      badge: inconsistenciasResumo?.total || 0, badgeTone: (inconsistenciasResumo?.criticas || 0) > 0 ? 'danger' : 'warning' },
    { id: 'import_export', label: 'Importação e exportação', icon: FileSpreadsheet, group: 'Gestão' },
    ...(pode('admin.usuarios') ? [{ id: 'administracao', label: 'Administração', icon: ShieldCheck, group: 'Gestão' as const }] : []),
  ];

  const paginaAtual = itensMenu.find((item) => item.id === activeTab);
  const descricoes: Record<string, string> = {
    acompanhamento: 'Consulte as metas e registre a produção semanal da rede.',
    dashboard: 'Acompanhe o cumprimento das metas e a produção dos instrumentos ativos.',
    contratos: 'Consulte os instrumentos de gestão, os planos de trabalho e as competências.',
    inconsistencias: 'Revise as pendências da competência e identifique o que precisa de correção.',
    import_export: 'Importe produção de uma planilha ou baixe relatórios da competência.',
    administracao: 'Gerencie usuários, sessões e registros de auditoria.',
  };

  const usaCompetencia = ['dashboard', 'inconsistencias', 'import_export'].includes(activeTab);
  const alertas = inconsistenciasResumo?.total || 0;
  const tomAlertas = (inconsistenciasResumo?.criticas || 0) > 0 ? 'is-danger' : '';

  // Contratos não dependem de competência: ficam acessíveis mesmo com o sistema sem nenhuma
  // (é por eles que se cria a primeira competência).
  const contratosView = (
    <ContratosView
      competencias={competencias}
      contracts={contracts}
      currentUser={currentUser}
      onRefresh={atualizarDados}
      onSelectCompetencia={(id) => {
        setSelectedCompetenciaId(id);
        setSelectedContratoId(competencias.find((c) => c.id === id)?.contrato_id ?? null);
        handleNavigateTab('acompanhamento');
      }}
    />
  );
  return (
    <div className="ma-workspace text-ink font-sans">
      <Header menuAberto={menuAberto} onAbrirMenu={() => setMenuAberto(true)} />
      {novaCompetencia && selectedContrato ? (
        <NovaCompetenciaModal contrato={selectedContrato} onClose={() => setNovaCompetencia(false)}
          onCreated={async (id) => { await loadInitialData(true); setSelectedCompetenciaId(id); }} />
      ) : null}
      {editarSemanas && selectedCompetencia ? (
        <EditarSemanasModal competencia={selectedCompetencia} onClose={() => setEditarSemanas(false)} onSaved={() => { atualizarDados(); setQuadroKey((k) => k + 1); }} />
      ) : null}
      {currentUser?.trocar_senha ? <TrocarSenhaModal obrigatoria /> : null}
      {showTrocarSenha && !currentUser?.trocar_senha ? <TrocarSenhaModal onClose={() => setShowTrocarSenha(false)} /> : null}

      <div className="ma-app">
      <Sidebar items={itensMenu} value={activeTab} onChange={(id) => handleNavigateTab(id)}
        aberto={menuAberto} onAbrir={() => setMenuAberto(true)} onFechar={() => setMenuAberto(false)}
        contracts={contracts} onContexto={escolherContrato}
        darkMode={darkMode} onToggleDarkMode={toggleDarkMode} onChangePassword={() => setShowTrocarSenha(true)} />

      <div className="ma-panel">
      <main className="ma-panel__main">
        <header className="ma-pagehead">
          <div className="ma-pagehead__text">
            <h1>{paginaAtual?.label}</h1>
            <p>{descricoes[activeTab]}</p>
          </div>
          <div className="ma-pagehead__actions">
            {usaCompetencia && selectedCompetencia ? (
              <label className="ma-pillselect">
                <Icon name={Calendar} size={16} />
                <select aria-label="Competência" value={selectedCompetencia.id} onChange={(e) => {
                  const c = competencias.find((x) => x.id === e.target.value);
                  setSelectedCompetenciaId(e.target.value);
                  if (c && selectedContratoId && c.contrato_id !== selectedContratoId) setSelectedContratoId(c.contrato_id);
                }}>
                  {competencias.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}{contracts.length > 1 && c.contrato_titulo ? ` · ${c.contrato_titulo}` : ''}</option>
                  ))}
                </select>
                <Icon name={ChevronDown} size={16} />
              </label>
            ) : null}
            <span className="ma-bell">
              <IconButton icon={Bell} variant="secondary" label={alertas ? `Inconsistências: ${alertas}` : 'Sem inconsistências'} onClick={() => handleNavigateTab('inconsistencias')} />
              {alertas ? <span className={`ma-count ${tomAlertas}`} aria-hidden="true">{alertas > 99 ? '99+' : alertas}</span> : null}
            </span>
            {activeTab === 'dashboard' && selectedCompetencia ? (
              <Button icon="clipboard-check" onClick={() => {
                setSelectedContratoId(selectedCompetencia.contrato_id);
                handleNavigateTab('acompanhamento');
              }}>Abrir acompanhamento</Button>
            ) : null}
          </div>
        </header>
        {activeTab === 'administracao' && pode('admin.usuarios') ? (
          <AdminView />
        ) : loading ? (
          <div className="flex flex-col items-center justify-center p-16 text-ink-muted" role="status">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mb-3"></div>
            <p className="text-body-strong">Carregando dados…</p>
          </div>
        ) : selectedCompetencia ? (
          <>
            {activeTab === 'acompanhamento' && (
              !selectedContrato ? (
                <SelecionarContrato contracts={contracts} competencias={competencias} onSelect={escolherContrato} />
              ) : !selectedLote ? (
                <SelecionarLote contrato={selectedContrato} competenciaId={selectedCompetencia.id}
                  onSelect={(l) => setSelectedLoteId(l.id)} onTrocarContrato={() => setSelectedContratoId(null)} />
              ) : (
                <div className="flex flex-col gap-6">
                  <CompetenciaBar
                    competencias={competenciasDoContrato.length ? competenciasDoContrato : competencias}
                    value={selectedCompetencia.id}
                    onChange={setSelectedCompetenciaId}
                    contrato={selectedContrato}
                    onTrocarContrato={() => setSelectedContratoId(null)}
                    lote={selectedLote}
                    onTrocarLote={() => setSelectedLoteId(null)}
                    acoes={<>
                      {pode('competencia.criar') ? <Button variant="secondary" icon="plus" onClick={() => setNovaCompetencia(true)}>Nova competência</Button> : null}
                      {pode('competencia.gerir') && selectedCompetencia.estado !== 'encerrada' ? <Button variant="secondary" icon="calendar" onClick={() => setEditarSemanas(true)}>Semanas</Button> : null}
                    </>}
                  />
                  <AcompanhamentoView
                    key={`${selectedCompetencia.id}-${quadroKey}`}
                    competencia={selectedCompetencia}
                    competencias={competencias}
                    lote={selectedLote}
                    currentUser={currentUser}
                    contracts={contracts}
                    inconsistenciasResumo={inconsistenciasResumo}
                    onNavigateTab={handleNavigateTab}

                  />
                </div>
              )
            )}

            {activeTab === 'dashboard' && (
              <VisaoGeralView
                contratoId={selectedContratoId ?? selectedCompetencia.contrato_id}
                competenciaId={selectedCompetencia.id}
                onSelectContrato={(id) => { const c = contracts.find((x) => x.id === id); if (c) escolherContrato(c); }}
                onSelectCompetencia={setSelectedCompetenciaId}
                resumo={inconsistenciasResumo}
                resumoCarregando={inconsistenciasLoading}
                onNavigateTab={handleNavigateTab}
                onAbrirAcompanhamento={(contratoId, competenciaId, loteId) => {
                  setSelectedCompetenciaId(competenciaId);
                  setSelectedContratoId(contratoId);
                  if (loteId) setSelectedLoteId(loteId);
                  handleNavigateTab('acompanhamento');
                }}
              />
            )}

            {activeTab === 'contratos' && contratosView}

            {activeTab === 'inconsistencias' && (
              <div className="flex flex-col gap-6">
                <InconsistenciasView
                  resumo={inconsistenciasResumo}
                  loading={inconsistenciasLoading}
                  onRefresh={() => fetchInconsistencias(selectedCompetenciaId)}
                  competencia={selectedCompetencia}
                  onNavigateTab={handleNavigateTab}
                />
              </div>
            )}

            {activeTab === 'import_export' && (
              <div className="flex flex-col gap-6">
                <ImportExportView
                  competencia={selectedCompetencia}
                  currentUser={currentUser}
                  onRefreshQuadro={atualizarDados}
                />
              </div>
            )}
          </>
        ) : activeTab === 'contratos' ? (
          contratosView
        ) : (
          <div className="ma-card text-center flex flex-col gap-3 items-center">
            <p className="text-body-strong text-ink">Nenhuma competência cadastrada no sistema.</p>
            <p className="text-body text-ink-muted">Crie a primeira em Contratos e convênios › Meses de Competência. A versão das metas (contrato original ou aditivo) é escolhida automaticamente pelo mês.</p>
            <Button onClick={() => handleNavigateTab('contratos')}>Abrir Contratos</Button>
          </div>
        )}
      </main>

      <footer className="ma-panel__footer">Secretaria Municipal de Saúde · Ubatuba</footer>
      </div>
      </div>
    </div>
  );
}
