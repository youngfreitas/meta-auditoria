import type { Competencia, Contract } from '../types';
import { Badge } from '../ui/Badge';
import { Icon } from '../ui/Icon';

const fmt = (d?: string | null) => (d ? d.split('-').reverse().join('/') : 'Não informado');

interface Props { contracts: Contract[]; competencias: Competencia[]; onSelect: (c: Contract) => void }

/** Tela inicial do Acompanhamento: escolha do contrato/convênio antes de carregar os profissionais. */
export function SelecionarContrato({ contracts, competencias, onSelect }: Props) {
  return (
    <section aria-labelledby="sel-contrato" className="flex flex-col gap-5">
      <div>
        <h2 id="sel-contrato" className="text-heading-2 text-ink">Selecione o contrato ou convênio</h2>
        <p className="text-body text-ink-muted">Escolha o contrato para acompanhar a produção dos profissionais vinculados a ele.</p>
      </div>
      {contracts.length === 0 ? <p className="text-body text-ink-muted">Nenhum contrato ou convênio cadastrado.</p> : (
        <ul className="ma-selection">
          {contracts.map((c) => {
            const comps = competencias.filter((x) => x.contrato_id === c.id);
            const abertas = comps.filter((x) => x.estado === 'aberta').length;
            const profs = Math.max(0, ...comps.map((x) => x.total_profissionais || 0));
            return (
              <li key={c.id}>
                <button type="button" onClick={() => onSelect(c)} className="ma-card ma-selection__item focus-ring transition-colors cursor-pointer">
                    <span className="ma-selection__icon"><Icon name="file-text" size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <h3>{c.titulo}</h3>
                      <p>{c.numero_processo}</p>
                      {c.entidade ? <p>{c.entidade}</p> : null}
                    </div>
                  <Icon name="chevron-right" size={20} />
                  <div className="ma-selection__tags">
                    <Badge tone="brand" icon={false}>{({ contrato_gestao: 'Contrato de gestão', convenio: 'Convênio' } as Record<string, string>)[c.tipo || 'contrato_gestao'] || String(c.tipo).replace('_', ' ')}</Badge>
                    <Badge tone={c.vigencia_inicio || c.vigencia_fim ? 'neutral' : 'warning'} icon={false}>{c.vigencia_inicio || c.vigencia_fim ? `Vigência ${fmt(c.vigencia_inicio)} a ${fmt(c.vigencia_fim)}` : 'Vigência a confirmar'}</Badge>
                    <Badge tone={abertas ? 'success' : 'neutral'} icon={abertas ? undefined : false}>{comps.length} competência(s){abertas ? ` · ${abertas} aberta(s)` : ''}</Badge>
                    {profs ? <Badge tone="neutral" icon={false}>{profs} profissionais</Badge> : null}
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
