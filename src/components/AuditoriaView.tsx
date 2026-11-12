import React, { useState, useEffect } from 'react';
import { History, Search, ShieldCheck, RefreshCw } from 'lucide-react';
import { AuditLog } from '../types';
import { api } from '../services/api';

export const AuditoriaView: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterText, setFilterText] = useState<string>('');

  const loadLogs = async () => {
    try {
      setLoading(true);
      const data = await api.getAuditLogs();
      setLogs(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const filteredLogs = logs.filter(
    (l) =>
      l.user_nome.toLowerCase().includes(filterText.toLowerCase()) ||
      l.acao.toLowerCase().includes(filterText.toLowerCase()) ||
      l.entidade.toLowerCase().includes(filterText.toLowerCase()) ||
      (l.justificativa && l.justificativa.toLowerCase().includes(filterText.toLowerCase()))
  );

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span>Trilha de Auditoria e Histórico de Alterações</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Registro imutável de autores, datas, valores anteriores, novos valores e justificativas obrigatórias.
          </p>
        </div>
        <button
          onClick={loadLogs}
          className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-xl transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Atualizar Logs</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="relative max-w-sm">
            <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Filtrar por autor, ação ou justificativa..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 dark:text-white"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Carregando logs de auditoria...</div>
        ) : filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">Nenhum registro encontrado.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="p-3">Data / Hora</th>
                  <th className="p-3">Usuário Responsável</th>
                  <th className="p-3">Ação</th>
                  <th className="p-3">Entidade Afetada</th>
                  <th className="p-3">Valor Anterior</th>
                  <th className="p-3">Novo Valor</th>
                  <th className="p-3">Justificativa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-mono text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString('pt-BR')}
                    </td>
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">
                      {log.user_nome}
                    </td>
                    <td className="p-3 font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                      {log.acao}
                    </td>
                    <td className="p-3 text-slate-600 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{log.entidade}</span>
                      <span className="block text-[10px] text-slate-400 font-mono">{log.entidade_id}</span>
                    </td>
                    <td className="p-3 text-slate-500 font-mono text-[11px]">
                      {log.valor_anterior || '-'}
                    </td>
                    <td className="p-3 text-slate-900 dark:text-slate-100 font-bold font-mono text-[11px]">
                      {log.valor_novo || '-'}
                    </td>
                    <td className="p-3 text-slate-600 dark:text-slate-300 italic text-[11px]">
                      {log.justificativa || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
