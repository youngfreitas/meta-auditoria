import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import type { ProfissionalEnquadrado } from '../../types';

const fmt = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '—');

/** Lista curta dos profissionais enquadrados em um contrato ou convênio. */
export function ProfissionaisEnquadrados({ contratoId }: { contratoId: string }) {
  const [lista, setLista] = useState<ProfissionalEnquadrado[] | null>(null);
  useEffect(() => {
    setLista(null);
    api.getProfissionaisDoContrato(contratoId).then(setLista).catch(() => setLista([]));
  }, [contratoId]);

  return (
    <section aria-labelledby="enq-titulo" className="p-4 rounded-md bg-surface-sunken border border-line/80">
      <h3 id="enq-titulo" className="text-xs uppercase font-bold text-ink-subtle tracking-wider mb-2">Profissionais enquadrados{lista ? ` (${lista.length})` : ''}</h3>
      {lista === null ? <p className="text-body text-ink-muted">Carregando…</p>
        : lista.length === 0 ? <p className="text-body text-ink-muted">Nenhum profissional enquadrado neste contrato. O enquadramento é feito em Cadastros › Profissionais.</p>
        : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-sm text-ink">
            {lista.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-2">
                <strong>{p.professional_nome}</strong>
                <span className="text-caption text-ink-muted">
                  {fmt(p.data_inicio)} a {p.data_fim ? fmt(p.data_fim) : 'em aberto'}
                  {p.aditivo_numero ? ` · Aditivo ${p.aditivo_numero}` : ''}{p.apostilamento_numero ? ` · Apostilamento ${p.apostilamento_numero}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
