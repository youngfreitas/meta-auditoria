import { Button, Input, Modal, Textarea } from '../ui';
import React, { useState } from 'react';
import { Check, AlertCircle } from 'lucide-react';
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
    <Modal title="Ajuste Autorizado de Meta de Trabalho" subtitle={<>{profissionalNome ? `${profissionalNome} · ` : ''}{atividade.descricao_atividade}</>} size="md" onClose={onClose}>
<form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="flex items-start gap-2 p-3 text-xs bg-danger-soft text-danger rounded-sm border border-danger/30">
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

          <Input label="Nova Meta Mensal Pactuada" hint={<>O valor será redistribuído automaticamente pelas 4 semanas da competência ativa.</>} type="number" min="0" required value={novaMeta} onChange={(e) => setNovaMeta(Math.max(0, parseInt(e.target.value, 10) || 0))} />

          <Textarea label="Justificativa Obrigatória (Auditoria)" required rows={3} placeholder="Ex: Ajuste proporcional decorrente de licença médica parcial ou alteração provisória pactuada com a coordenação..." value={motivo} onChange={(e) => setMotivo(e.target.value)} />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <Button variant="secondary" type="button" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button icon={Check} type="submit" disabled={loading}>{loading ? 'Salvando...' : 'Confirmar Ajuste'}</Button>
          </div>
        </form>
</Modal>
  );
};
