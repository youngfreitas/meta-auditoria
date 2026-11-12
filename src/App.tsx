/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { AcompanhamentoView } from './components/AcompanhamentoView';
import { DashboardView } from './components/DashboardView';
import { ContratosView } from './components/ContratosView';
import { CadastrosView } from './components/CadastrosView';
import { ImportExportView } from './components/ImportExportView';
import { AuditoriaView } from './components/AuditoriaView';
import { InconsistenciasView } from './components/InconsistenciasView';
import { Competencia, User, Contract, InconsistenciasResumo } from './types';
import { api } from './services/api';
import { ShieldCheck, HeartHandshake } from 'lucide-react';
import { OperadoresModal } from './components/OperadoresModal';

export default function App() {
  const [activeTab, setActiveTab] = useState<string>('acompanhamento');
  const [competencias, setCompetencias] = useState<Competencia[]>([]);
  const [selectedCompetenciaId, setSelectedCompetenciaId] = useState<string>('2026-01');
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [showOperadoresModal, setShowOperadoresModal] = useState<boolean>(false);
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

  const handleSelectUser = (user: User) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('current_operator_id', user.id);
    } catch {}
  };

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
  const loadInitialData = async () => {
    try {
      setLoading(true);
      const [comps, usrs, ctrs] = await Promise.all([
        api.getCompetencias(),
        api.getUsers(),
        api.getContratos(),
      ]);
      setCompetencias(comps);
      setUsers(usrs);
      setContracts(ctrs);

      if (usrs.length > 0) {
        const savedId = localStorage.getItem('current_operator_id');
        const matched = savedId ? usrs.find((u) => u.id === savedId) : null;
        setCurrentUser(matched || usrs[0]);
      }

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
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCompetenciaId) {
      fetchInconsistencias(selectedCompetenciaId);
    }
  }, [selectedCompetenciaId]);

  const handleRefreshUsers = async () => {
    try {
      const usrs = await api.getUsers();
      setUsers(usrs);
      if (currentUser) {
        const updated = usrs.find((u) => u.id === currentUser.id);
        if (updated) setCurrentUser(updated);
      }
    } catch (e) {
      console.error('Erro ao atualizar lista de operadores:', e);
    }
  };

  const handleNavigateTab = (tab: string, _subtab?: string, _filtro?: string) => {
    setActiveTab(tab);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const selectedCompetencia = competencias.find((c) => c.id === selectedCompetenciaId) || competencias[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      <Header
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        competencias={competencias}
        selectedCompetenciaId={selectedCompetenciaId}
        onSelectCompetencia={setSelectedCompetenciaId}
        currentUser={currentUser}
        users={users}
        onSelectUser={handleSelectUser}
        onOpenOperadoresModal={() => setShowOperadoresModal(true)}
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        inconsistenciasResumo={inconsistenciasResumo}
      />

      <OperadoresModal
        isOpen={showOperadoresModal}
        onClose={() => setShowOperadoresModal(false)}
        currentUser={currentUser}
        users={users}
        onSelectUser={handleSelectUser}
        onRefreshUsers={handleRefreshUsers}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-16 text-slate-400">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-3"></div>
            <p className="text-sm font-semibold">Inicializando Sistema de Gestão de Saúde de Ubatuba...</p>
          </div>
        ) : selectedCompetencia ? (
          <>
            {activeTab === 'acompanhamento' && (
              <AcompanhamentoView
                competencia={selectedCompetencia}
                competencias={competencias}
                currentUser={currentUser}
                contracts={contracts}
                inconsistenciasResumo={inconsistenciasResumo}
                onNavigateTab={handleNavigateTab}
              />
            )}

            {activeTab === 'dashboard' && (
              <DashboardView
                competencia={selectedCompetencia}
                onGoToAcompanhamento={() => setActiveTab('acompanhamento')}
              />
            )}

            {activeTab === 'contratos' && (
              <ContratosView
                competencias={competencias}
                contracts={contracts}
                currentUser={currentUser}
                onRefresh={loadInitialData}
                onSelectCompetencia={(id) => {
                  setSelectedCompetenciaId(id);
                  setActiveTab('acompanhamento');
                }}
              />
            )}

            {activeTab === 'cadastros' && (
              <CadastrosView
                contracts={contracts}
                currentUser={currentUser}
                competencias={competencias}
                activeCompetenciaId={selectedCompetenciaId}
                onRefreshAll={loadInitialData}
              />
            )}

            {activeTab === 'inconsistencias' && (
              <InconsistenciasView
                resumo={inconsistenciasResumo}
                loading={inconsistenciasLoading}
                onRefresh={() => fetchInconsistencias(selectedCompetenciaId)}
                competencia={selectedCompetencia}
                onNavigateTab={handleNavigateTab}
              />
            )}

            {activeTab === 'import_export' && (
              <ImportExportView
                competencia={selectedCompetencia}
                currentUser={currentUser}
                onRefreshQuadro={loadInitialData}
              />
            )}

            {activeTab === 'auditoria' && <AuditoriaView />}
          </>
        ) : (
          <div className="text-center p-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
              Nenhuma competência cadastrada no sistema.
            </p>
          </div>
        )}
      </main>

      {/* Institutional Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-6 mt-12 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              Secretaria Municipal de Saúde de Ubatuba (SMS Ubatuba)
            </span>
            <span>• Contrato de Gestão 69/2025</span>
          </div>

          <div className="flex items-center gap-4 text-[11px]">
            <span>Redistribuição Semanal de Saldos Ativa</span>
            <span>•</span>
            <span>Fuso: America/Sao_Paulo</span>
            <span>•</span>
            <span className="font-mono">v1.0.0-prod</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
