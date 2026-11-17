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
        <h2 id="sel-contrato" className="text-title text-ink">Selecione o contrato ou convênio</h2>
        <p className="text-body text-ink-muted">Escolha o contrato para acompanhar a produção dos profissionais vinculados a ele.</p>
      </div>
      {contracts.length === 0 ? <p className="text-body text-ink-muted">Nenhum contrato ou convênio cadastrado.</p> : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contracts.map((c) => {
            const comps = competencias.filter((x) => x.contrato_id === c.id);
            const abertas = comps.filter((x) => x.estado === 'aberta').length;
            const profs = Math.max(0, ...comps.map((x) => x.total_profissionais || 0));
            return (
              <li key={c.id}>
                <button type="button" onClick={() => onSelect(c)} className="ma-card w-full text-left flex flex-col gap-3 hover:shadow-md focus-ring transition-shadow cursor-pointer">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 text-accent-ink"><Icon name="file-text" size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="text-body-strong text-ink">{c.titulo}</div>
                      <div className="text-caption text-ink-muted font-mono">{c.numero_processo}</div>
                    </div>
                    <Icon name="chevron-right" size={20} />
                  </div>
                  {c.entidade ? <div className="text-caption text-ink-muted">{c.entidade}</div> : null}
                  <div className="flex flex-wrap gap-2 items-center">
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
