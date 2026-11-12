import React, { useState } from 'react';
import {
  Calendar,
  Copy,
  Plus,
  Lock,
  Unlock,
  AlertCircle,
  CheckCircle,
  FileText,
  Layers,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { Competencia, Contract, User } from '../types';
import { api } from '../services/api';

interface CompetenciasViewProps {
  competencias: Competencia[];
  contracts: Contract[];
  currentUser: User | null;
  onRefresh: () => void;
  onSelectCompetencia: (id: string) => void;
}

export const CompetenciasView: React.FC<CompetenciasViewProps> = ({
  competencias,
  contracts,
  currentUser,
  onRefresh,
  onSelectCompetencia,
}) => {
  // New Competencia Modal
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [newAno, setNewAno] = useState<number>(2026);
  const [newMes, setNewMes] = useState<number>(3); // Março/2026
  const [newContratoId, setNewContratoId] = useState<string>(contracts[0]?.id || 'contrato-69-2025');

  // Copy Month Modal
  const [showCopyModal, setShowCopyModal] = useState<boolean>(false);
  const [copyTargetId, setCopyTargetId] = useState<string>('');
  const [copySourceId, setCopySourceId] = useState<string>('');
  const [copyPreview, setCopyPreview] = useState<any | null>(null);

  // Status Change / Reopen Modal
  const [statusModalComp, setStatusModalComp] = useState<Competencia | null>(null);
  const [targetStatus, setTargetStatus] = useState<string>('');
  const [reopenJustificativa, setReopenJustificativa] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const mesesNomes = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `${newAno}-${String(newMes).padStart(2, '0')}`;
    const nome = `${mesesNomes[newMes - 1]}/${newAno}`;

    try {
      setLoading(true);
      await api.createCompetencia({
        id,
        nome,
        ano: newAno,
        mes: newMes,
        contrato_id: newContratoId,
        user_id: currentUser?.id || 'usr-admin',
        user_nome: currentUser?.nome || 'Usuário',
      });
      setMessage({ text: `Competência ${nome} criada com sucesso!`, type: 'success' });
      setShowCreateModal(false);
      onRefresh();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleCopyConfig = async () => {
    if (!copyTargetId || !copySourceId) return;
    try {
      setLoading(true);
      const res = await api.copiarCompetencia(copyTargetId, copySourceId, {
        id: currentUser?.id || 'usr-admin',
        nome: currentUser?.nome || 'Usuário',
      });
      setMessage({
        text: `Configuração copiada com sucesso! ${res.vinculos_copiados} vínculos e cadastros foram replicados. Nenhuma produção do mês anterior foi copiada, garantindo a integridade dos saldos.`,
        type: 'success',
      });
      setShowCopyModal(false);
      onRefresh();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalComp || !targetStatus) return;

    try {
      setLoading(true);
      await api.updateCompetenciaStatus(
        statusModalComp.id,
        targetStatus,
        {
          id: currentUser?.id || 'usr-admin',
          nome: currentUser?.nome || 'Operador',
          perfil: currentUser?.perfil || 'operador',
        },
        reopenJustificativa
      );
      setMessage({
        text: `Status da competência ${statusModalComp.nome} alterado para "${targetStatus.replace('_', ' ')}"!`,
        type: 'success',
      });
      setStatusModalComp(null);
      setReopenJustificativa('');
      onRefresh();
    } catch (err: any) {
      setMessage({ text: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Gestão de Competências Mensais e Contratos</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Controle de vigência, cópia de lotações entre meses e bloqueio seguro por encerramento de período.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => setShowCopyModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl transition"
          >
            <Copy className="w-4 h-4 text-slate-500" />
            <span>Copiar Mês Anterior</span>
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Nova Competência</span>
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center gap-2.5 ${
            message.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
              : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800'
          }`}
        >
          {message.type === 'success' ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      {/* Competências List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {competencias.map((comp) => {
          const isAberta = comp.estado === 'aberta';
          const isEncerrada = comp.estado === 'encerrada';
          const isPreparacao = comp.estado === 'em_preparacao';

          return (
            <div
              key={comp.id}
              className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-slate-400">
                    {comp.id}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                      isAberta
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200'
                        : isPreparacao
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-200'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300'
                    }`}
                  >
                    {comp.estado === 'aberta' ? 'Aberta para Lançamento' : comp.estado === 'em_preparacao' ? 'Em Preparação' : 'Encerrada (Consulta)'}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-2">
                  {comp.nome}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {comp.contrato_titulo || 'Contrato 69/2025'}
                </p>

                <div className="grid grid-cols-2 gap-2 mt-4 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Profissionais</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{comp.total_profissionais || 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-bold">Vínculos Alocados</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{comp.total_vinculos || 0}</span>
                  </div>
                </div>

                {isEncerrada && (
                  <div className="mt-3 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg">
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Encerrada por <strong>{comp.encerrada_por || 'Gestão'}</strong></span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  onClick={() => onSelectCompetencia(comp.id)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <span>Ver Quadro</span>
                  <ArrowRight className="w-3 h-3" />
                </button>

                <div className="flex items-center gap-1.5">
                  {isEncerrada ? (
                    <button
                      onClick={() => {
                        setStatusModalComp(comp);
                        setTargetStatus('aberta');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 rounded-lg transition"
                    >
                      Reabrir Mês
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setStatusModalComp(comp);
                        setTargetStatus('encerrada');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 rounded-lg transition"
                    >
                      Encerrar Mês
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Contract & Lots Information */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-600" />
          <span>Estrutura de Lotes do Contrato 69/2025</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {contracts[0]?.lots?.map((lot) => (
            <div key={lot.id} className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400">
                Lote {lot.numero}
              </span>
              <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                {lot.area}
              </h4>
            </div>
          ))}
        </div>
      </div>

      {/* Modal: Nova Competência */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Criar Nova Competência</h3>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Mês</label>
                  <select
                    value={newMes}
                    onChange={(e) => setNewMes(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium"
                  >
                    {mesesNomes.map((m, idx) => (
                      <option key={idx + 1} value={idx + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Ano</label>
                  <input
                    type="number"
                    value={newAno}
                    onChange={(e) => setNewAno(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Contrato de Gestão</label>
                <select
                  value={newContratoId}
                  onChange={(e) => setNewContratoId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium"
                >
                  {contracts.map((c) => (
                    <option key={c.id} value={c.id}>{c.titulo} ({c.numero_processo})</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  {loading ? 'Criando...' : 'Criar Competência'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Copiar Configuração de Outro Mês (Section 3 & Section 15 criterion 13) */}
      {showCopyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Copy className="w-5 h-5 text-blue-600" />
              <span>Copiar Configuração entre Meses</span>
            </h3>

            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <strong className="block">Garantia Regulatória do Sistema:</strong>
              <p>
                A cópia transfere cadastros, lotações, equipes e modelos de metas selecionadas. <strong>Nunca copia a produção lançada, situação de encerramento ou saldos não cumpridos</strong> do mês anterior.
              </p>
              <p>
                A população dos ACS é trazida como <em>sugestão explicitamente identificada</em> para confirmação pelo gestor da unidade.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Mês de Origem (Copiar de:)</label>
                <select
                  value={copySourceId}
                  onChange={(e) => setCopySourceId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                >
                  <option value="">Selecione a origem...</option>
                  {competencias.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome} ({c.estado})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Mês de Destino (Aplicar em:)</label>
                <select
                  value={copyTargetId}
                  onChange={(e) => setCopyTargetId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg font-medium"
                >
                  <option value="">Selecione o destino...</option>
                  {competencias.filter((c) => c.estado !== 'encerrada').map((c) => (
                    <option key={c.id} value={c.id}>{c.nome} ({c.estado})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCopyModal(false)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!copySourceId || !copyTargetId || loading}
                onClick={handleCopyConfig}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
              >
                {loading ? 'Copiando...' : 'Confirmar Cópia'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reabertura ou Encerramento com Justificativa */}
      {statusModalComp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              <span>
                {targetStatus === 'encerrada' ? 'Encerrar Competência' : 'Reabrir Competência Encerrada'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Competência: <strong>{statusModalComp.nome}</strong>
            </p>

            <form onSubmit={handleStatusChange} className="space-y-4">
              {targetStatus === 'aberta' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Justificativa Obrigatória de Reabertura (Auditoria)
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Informe a justificativa formal para a reabertura..."
                    value={reopenJustificativa}
                    onChange={(e) => setReopenJustificativa(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs"
                  />
                </div>
              )}

              {targetStatus === 'encerrada' && (
                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs text-slate-600 dark:text-slate-300">
                  Ao encerrar a competência, todos os lançamentos ficam bloqueados para edição e os relatórios ficam congelados para auditoria.
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setStatusModalComp(null)}
                  className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  {loading ? 'Salvando...' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
