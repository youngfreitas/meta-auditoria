import React, { useState } from 'react';
import { X, Check, AlertCircle } from 'lucide-react';
import { AtividadeCalculada } from '../types';

interface AjusteMetaModalProps {
  atividade: AtividadeCalculada | null;
  profissionalNome?: string;
  onClose: () => void;
  onConfirm: (vinculoMetaId: string, novaMeta: number, motivo: string) => Promise<void>;
}

export const AjusteMetaModal: React.FC<AjusteMetaModalProps> = ({
  atividade,
  profissionalNome,
  onClose,
  onConfirm,
}) => {
  if (!atividade) return null;

  const [novaMeta, setNovaMeta] = useState<number>(atividade.meta_mensal);
  const [motivo, setMotivo] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivo || motivo.trim().length < 5) {
      setError('Informe uma justificativa clara para o ajuste da meta (mínimo 5 caracteres).');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      await onConfirm(atividade.id, novaMeta, motivo.trim());
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao salvar alteração da meta');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Ajuste Autorizado de Meta de Trabalho
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {profissionalNome ? `${profissionalNome} • ` : ''}{atividade.descricao_atividade}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 p-3 text-xs bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 rounded-lg border border-red-200 dark:border-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block font-medium">Referência do Modelo:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {atividade.quantidade_referencia ?? 'Sem quota'} ({atividade.periodicidade})
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block font-medium">Meta Mensal Atual:</span>
              <span className="font-bold text-blue-600 dark:text-blue-400 text-sm">
                {atividade.meta_mensal}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nova Meta Mensal Pactuada
            </label>
            <input
              type="number"
              min="0"
              required
              value={novaMeta}
              onChange={(e) => setNovaMeta(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-sm font-semibold focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-white"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              O valor será redistribuído automaticamente pelas 4 semanas da competência ativa.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Justificativa Obrigatória (Auditoria)
            </label>
            <textarea
              required
              rows={3}
              placeholder="Ex: Ajuste proporcional decorrente de licença médica parcial ou alteração provisória pactuada com a coordenação..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 focus:outline-none dark:text-white placeholder:text-slate-400"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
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
              <span>{loading ? 'Salvando...' : 'Confirmar Ajuste'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
