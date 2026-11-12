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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-dock/60 backdrop-blur-sm p-4">
      <div className="bg-surface rounded-lg max-w-lg w-full border border-line shadow-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <div>
            <h3 className="text-base font-bold text-ink">
              Ajuste Autorizado de Meta de Trabalho
            </h3>
            <p className="text-xs text-ink-muted">
              {profissionalNome ? `${profissionalNome} • ` : ''}{atividade.descricao_atividade}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-sm text-ink-subtle hover:text-ink-muted hover:bg-surface-sunken transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2 p-3 text-xs bg-danger-soft text-danger rounded-sm border border-danger/30">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 p-3 bg-surface-sunken rounded-md border border-line text-xs">
            <div>
              <span className="text-ink-muted block font-medium">Referência do Modelo:</span>
              <span className="font-semibold text-ink">
                {atividade.quantidade_referencia ?? 'Sem quota'} ({atividade.periodicidade})
              </span>
            </div>
            <div>
              <span className="text-ink-muted block font-medium">Meta Mensal Atual:</span>
              <span className="font-bold text-accent-ink text-sm">
                {atividade.meta_mensal}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Nova Meta Mensal Pactuada
            </label>
            <input
              type="number"
              min="0"
              required
              value={novaMeta}
              onChange={(e) => setNovaMeta(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="w-full px-3 py-2 bg-surface border border-line rounded-sm text-sm font-semibold focus:ring-2 focus:ring-focus-ring focus:outline-none"
            />
            <p className="text-[11px] text-ink-subtle mt-1">
              O valor será redistribuído automaticamente pelas 4 semanas da competência ativa.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              Justificativa Obrigatória (Auditoria)
            </label>
            <textarea
              required
              rows={3}
              placeholder="Ex: Ajuste proporcional decorrente de licença médica parcial ou alteração provisória pactuada com a coordenação..."
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-full px-3 py-2 bg-surface border border-line rounded-sm text-xs focus:ring-2 focus:ring-focus-ring focus:outline-none placeholder:text-ink-subtle"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-ink hover:bg-surface-sunken rounded-sm transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-on-primary bg-primary hover:bg-primary-hover rounded-full shadow-sm transition disabled:opacity-50"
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
