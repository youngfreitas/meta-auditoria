import type { Competencia, Contract } from '../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Select } from '../ui/Input';

const ESTADOS: Record<string, { tone: 'success' | 'warning' | 'neutral'; label: string }> = {
  aberta: { tone: 'success', label: 'Aberta' },
  em_preparacao: { tone: 'warning', label: 'Em preparação' },
  encerrada: { tone: 'neutral', label: 'Encerrada' },
};

interface Props {
  competencias: Competencia[];
  value: string;
  onChange: (id: string) => void;
  /** Quando informado, mostra o contrato escolhido e o botão para trocá-lo. */
  contrato?: Contract | null;
  onTrocarContrato?: () => void;
}

/** Seletor de competência exibido dentro das abas (não mais no menu principal). */
export function CompetenciaBar({ competencias, value, onChange, contrato, onTrocarContrato }: Props) {
  const atual = competencias.find((c) => c.id === value);
  const estado = atual ? ESTADOS[atual.estado] : undefined;
  const varios = new Set(competencias.map((c) => c.contrato_id)).size > 1;
  return (
    <div className="ma-card flex flex-wrap items-end gap-x-4 gap-y-3 !py-4">
      {contrato ? (
        <div className="min-w-0 flex-1 basis-60">
          <div className="text-caption text-ink-muted">Contrato / convênio</div>
          <div className="text-body-strong text-ink truncate">{contrato.titulo}</div>
        </div>
      ) : null}
      <Select label="Competência" value={value} onChange={(e) => onChange(e.target.value)} fieldClassName="min-w-[200px]">
        {competencias.map((c) => (
          <option key={c.id} value={c.id}>{c.nome}{varios && c.contrato_titulo ? ` · ${c.contrato_titulo}` : ''}</option>
        ))}
      </Select>
      {estado ? <div className="pb-2"><Badge tone={estado.tone} icon={estado.tone === 'neutral' ? false : undefined}>{estado.label}</Badge></div> : null}
      {onTrocarContrato ? <Button variant="secondary" icon="file-text" onClick={onTrocarContrato}>Trocar contrato</Button> : null}
    </div>
  );
}
