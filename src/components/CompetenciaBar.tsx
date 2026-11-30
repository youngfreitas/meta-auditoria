import type { ReactNode } from 'react';
import type { Competencia, Contract, ContractLot } from '../types';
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
  /** Botões extras ao lado de "Trocar contrato". */
  acoes?: ReactNode;
  lote?: ContractLot | null;
  onTrocarLote?: () => void;
}

/** Seletor de competência exibido dentro das abas (não mais no menu principal). */
export function CompetenciaBar({ competencias, value, onChange, contrato, onTrocarContrato, acoes, lote, onTrocarLote }: Props) {
  const atual = competencias.find((c) => c.id === value);
  const estado = atual ? ESTADOS[atual.estado] : undefined;
  const varios = new Set(competencias.map((c) => c.contrato_id)).size > 1;
  return (
    <div className="ma-card ma-compbar !py-4">
      {contrato ? (
        <div className="ma-compbar__contrato">
          <div className="text-caption text-ink-muted">Contrato / convênio</div>
          <div className="text-body-strong text-ink truncate">{contrato.titulo}{lote ? ` · Lote ${lote.numero} (${lote.area})` : ''}</div>
        </div>
      ) : null}
      <div className="ma-compbar__acoes">
        <div className="ma-compbar__campo">
          <span className="ma-compbar__rotulo" id="rot-competencia">Competência</span>
          <Select aria-labelledby="rot-competencia" value={value} onChange={(e) => onChange(e.target.value)}>
            {competencias.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}{varios && c.contrato_titulo ? ` · ${c.contrato_titulo}` : ''}</option>
            ))}
          </Select>
          {estado ? <Badge tone={estado.tone} icon={estado.tone === 'neutral' ? false : undefined}>{estado.label}</Badge> : null}
        </div>
        {acoes}
        {onTrocarLote ? <Button variant="secondary" icon="users" onClick={onTrocarLote}>Trocar lote</Button> : null}
        {onTrocarContrato ? <Button variant="secondary" icon="file-text" onClick={onTrocarContrato}>Trocar contrato</Button> : null}
      </div>
    </div>
  );
}
