/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Button } from './ui/Button';
import { NovaCompetenciaModal } from './components/NovaCompetenciaModal';
import { EditarSemanasModal } from './components/EditarSemanasModal';
import { Header } from './components/Header';
import { Sidebar, type SidebarItem } from './ui/Sidebar';
import { ClipboardCheck, LayoutDashboard, FileText, TriangleAlert, FileSpreadsheet, ShieldCheck } from 'lucide-react';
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
    setActiveSubtab(subtab);
    setActiveFiltro(filtro);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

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
    { id: 'acompanhamento', label: 'Acompanhamento', icon: ClipboardCheck },
    { id: 'dashboard', label: 'Visão geral', icon: LayoutDashboard },
    { id: 'contratos', label: 'Contratos e convênios', icon: FileText },
    { id: 'inconsistencias', label: 'Inconsistências e alertas', icon: TriangleAlert,
      badge: inconsistenciasResumo?.total || 0, badgeTone: (inconsistenciasResumo?.criticas || 0) > 0 ? 'danger' : 'warning' },
    { id: 'import_export', label: 'Importação e exportação', icon: FileSpreadsheet },
    ...(pode('admin.usuarios') ? [{ id: 'administracao', label: 'Administração', icon: ShieldCheck }] : []),
  ];

  const barraCompetencia = (
    <CompetenciaBar competencias={competencias} value={selectedCompetencia?.id ?? ''} onChange={setSelectedCompetenciaId} />
  );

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
    <div className="ma-page min-h-screen text-ink flex flex-col font-sans">
      <Header
        onChangePassword={() => setShowTrocarSenha(true)}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        onAbrirMenu={() => setMenuAberto(true)}
      />
      {novaCompetencia && selectedContrato ? (
        <NovaCompetenciaModal contrato={selectedContrato} onClose={() => setNovaCompetencia(false)}
          onCreated={async (id) => { await loadInitialData(true); setSelectedCompetenciaId(id); }} />
      ) : null}
      {editarSemanas && selectedCompetencia ? (
        <EditarSemanasModal competencia={selectedCompetencia} onClose={() => setEditarSemanas(false)} onSaved={() => { atualizarDados(); setQuadroKey((k) => k + 1); }} />
      ) : null}
      <div className="ma-shell">
      <Sidebar items={itensMenu} value={activeTab} onChange={(id) => handleNavigateTab(id)} aberto={menuAberto} onFechar={() => setMenuAberto(false)} />

      {currentUser?.trocar_senha ? <TrocarSenhaModal obrigatoria /> : null}
      {showTrocarSenha && !currentUser?.trocar_senha ? <TrocarSenhaModal onClose={() => setShowTrocarSenha(false)} /> : null}

      <div className="ma-shell__main">
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-6">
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
              <VisaoGeralView onAbrirAcompanhamento={(contratoId, competenciaId) => {
                setSelectedCompetenciaId(competenciaId);
                setSelectedContratoId(contratoId);
                handleNavigateTab('acompanhamento');
              }} />
            )}

            {activeTab === 'contratos' && contratosView}

            {activeTab === 'inconsistencias' && (
              <div className="flex flex-col gap-6">
                {barraCompetencia}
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
                {barraCompetencia}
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
            <button type="button" className="px-4 py-2 text-xs font-bold text-on-primary bg-primary hover:bg-primary-hover rounded-full" onClick={() => handleNavigateTab('contratos')}>Abrir Contratos</button>
          </div>
        )}
      </main>

      <footer className="border-t border-line py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-2 text-caption text-ink-muted">
          <span>SMS Ubatuba · Contrato nº 69/2025</span>
          <span>Fuso: America/Sao_Paulo</span>
        </div>
      </footer>
      </div>
      </div>
    </div>
  );
}
