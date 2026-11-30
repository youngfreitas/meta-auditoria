import { useEffect, useState } from 'react';
import { api } from '../services/api';
import type { Contract, ContractLot } from '../types';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';

interface Props {
  contrato: Contract;
  competenciaId?: string;
  onSelect: (lote: ContractLot) => void;
  onTrocarContrato: () => void;
}

/** Segunda etapa do Acompanhamento: um card por lote do contrato escolhido. */
export function SelecionarLote({ contrato, competenciaId, onSelect, onTrocarContrato }: Props) {
  const [contagem, setContagem] = useState<Record<string, { unidades: number; profissionais: number }>>({});

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [unidades, vinculos] = await Promise.all([
          api.getUnidades(),
          competenciaId ? api.getVinculos({ competencia_id: competenciaId }) : Promise.resolve([]),
        ]);
        const loteDaUnidade = new Map(unidades.map((u) => [u.id, u.lote_id]));
        const c: Record<string, { unidades: number; profissionais: number }> = {};
        const get = (l: string) => (c[l] ??= { unidades: 0, profissionais: 0 });
        unidades.forEach((u) => { get(u.lote_id).unidades++; });
        const vistos = new Set<string>();
        vinculos.forEach((v) => {
          const l = loteDaUnidade.get(v.unit_id);
          if (!l || vistos.has(`${l}|${v.professional_id}`)) return;
          vistos.add(`${l}|${v.professional_id}`);
          get(l).profissionais++;
        });
        if (vivo) setContagem(c);
      } catch (e) { console.error(e); }
    })();
    return () => { vivo = false; };
  }, [competenciaId]);

  const lotes = contrato.lots ?? [];
  return (
    <section aria-labelledby="sel-lote" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="sel-lote" className="text-heading-2 text-ink">Selecione o lote</h2>
          <p className="text-body text-ink-muted">{contrato.titulo}</p>
        </div>
        <Button variant="secondary" icon="file-text" onClick={onTrocarContrato}>Trocar contrato</Button>
      </div>
      {lotes.length === 0 ? <p className="text-body text-ink-muted">Este contrato não tem lotes cadastrados.</p> : (
        <ul className="ma-selection">
          {lotes.map((l) => {
            const n = contagem[l.id];
            return (
              <li key={l.id}>
                <button type="button" onClick={() => onSelect(l)} className="ma-card ma-selection__item focus-ring transition-colors cursor-pointer">
                    <span className="ma-selection__icon"><Icon name="users" size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <h3>Lote {l.numero}</h3>
                      <div className="text-caption text-ink-muted">{l.area}</div>
                    </div>
                  <Icon name="chevron-right" size={20} />
                  <div className="ma-selection__tags">
                    <Badge tone="neutral" icon={false}>{n?.unidades ?? 0} unidade(s)</Badge>
                    <Badge tone="neutral" icon={false}>{n?.profissionais ?? 0} profissional(is)</Badge>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
