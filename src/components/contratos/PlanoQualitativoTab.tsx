import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Contract, MetaQualitativa } from '../../types';
import { SeletorVersao } from './MetasPlanoTab';

interface Props { contract: Contract; modeloId: string; onModelo: (id: string) => void }

function porGrupo(linhas: MetaQualitativa[]) {
  const m = new Map<string, MetaQualitativa[]>();
  for (const l of linhas) {
    const k = l.grupo || 'Metas qualitativas';
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(l);
  }
  return [...m.entries()];
}

/** Metas qualitativas (por lote) e indicadores de financiamento da APS (C/M/B) da versão selecionada. */
export function PlanoQualitativoTab({ contract, modeloId, onModelo }: Props) {
  const modelos = contract.modelos ?? [];
  const modelo = modelos.find((m) => m.id === modeloId) ?? modelos[modelos.length - 1];
  const [aberto, setAberto] = useState<Record<string, boolean>>({});
  if (!modelo) return null;

  const qualitativas = (contract.metas_qualitativas ?? []).filter((q) => q.modelo_id === modelo.id);
  const indicadores = (contract.indicadores ?? []).filter((i) => i.modelo_id === modelo.id);
  const lotes = contract.lots ?? [];

  return (
    <div className="space-y-6 pt-3 border-t border-line">
      <div className="space-y-2">
        <h3 className="text-sm font-bold text-ink">Metas qualitativas e indicadores</h3>
        <p className="text-xs text-ink-muted">Valores transcritos como impressos no plano (ex.: “≥90%”, “60 pacientes”). Versão exibida:</p>
        <SeletorVersao modelos={modelos} valor={modelo.id} onChange={onModelo} />
        {modelos.length < 2 && <p className="text-xs font-semibold text-ink">{modelo.versao}</p>}
      </div>

      <section className="space-y-4" aria-label="Metas qualitativas">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-accent-ink">Metas qualitativas</h4>
        {qualitativas.length === 0 && <p className="text-xs text-ink-subtle">Nenhuma meta qualitativa nesta versão.</p>}
        {lotes.map((lote) => {
          const doLote = qualitativas.filter((q) => q.lote_id === lote.id);
          if (doLote.length === 0) return null;
          return (
            <div key={lote.id} className="space-y-3">
              <h5 className="text-xs font-bold text-ink">Lote {lote.numero} — {lote.area}</h5>
              {porGrupo(doLote).map(([grupo, linhas]) => {
                const ano1 = linhas[0].ano_1;
                const ano2 = linhas[0].ano_2;
                return (
                  <div key={grupo} className="border border-line rounded-md overflow-hidden">
                    <div className="px-3 py-2 bg-surface-sunken text-xs font-bold text-ink flex flex-wrap items-center gap-2">
                      <span>{grupo}</span>
                      {linhas[0].fonte_pagina && <span className="font-normal text-ink-muted">{linhas[0].fonte_pagina}</span>}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-ink-muted border-b border-line">
                          <tr>
                            <th className="p-2.5 font-semibold">Meta</th>
                            <th className="p-2.5 font-semibold">Indicador</th>
                            <th className="p-2.5 font-semibold text-right">{ano1}</th>
                            {ano2 ? <th className="p-2.5 font-semibold text-right">{ano2}</th> : null}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line text-ink">
                          {linhas.map((q) => (
                            <tr key={q.id}>
                              <td className="p-2.5">{q.meta}</td>
                              <td className="p-2.5 text-ink-muted">{q.indicador || '—'}</td>
                              <td className="p-2.5 text-right font-mono font-bold whitespace-nowrap">{q.valor_ano_1 ?? '—'}</td>
                              {ano2 ? <td className="p-2.5 text-right font-mono font-bold whitespace-nowrap">{q.valor_ano_2 ?? '—'}</td> : null}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </section>

      <section className="space-y-3" aria-label="Indicadores de financiamento da APS">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-accent-ink">Indicadores de financiamento da APS</h4>
        <p className="text-xs text-ink-muted">Eixos C (cuidado longitudinal), M (eMulti) e B (saúde bucal). São critérios descritivos: o plano não traz metas percentuais.</p>
        {indicadores.length === 0 && <p className="text-xs text-ink-subtle">Nenhum indicador nesta versão.</p>}
        {indicadores.map((ind) => {
          const k = `${modelo.id}|${ind.codigo}`;
          const open = aberto[k] ?? false;
          return (
            <div key={ind.id} className="border border-line rounded-md overflow-hidden">
              <button onClick={() => setAberto({ ...aberto, [k]: !open })} aria-expanded={open} className="w-full flex items-center gap-2 px-3 py-2.5 text-left text-xs bg-surface">
                {open ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
                <span className="px-1.5 py-0.5 rounded bg-accent-soft text-accent-ink font-extrabold font-mono">{ind.codigo}</span>
                <span className="font-bold text-ink">{ind.titulo}</span>
                {ind.fonte_pagina && <span className="ml-auto text-ink-muted hidden sm:inline">{ind.fonte_pagina}</span>}
              </button>
              {open && (
                <div className="px-4 py-3 space-y-2 text-xs text-ink bg-surface-sunken/40 border-t border-line">
                  {ind.descricao && <p className="leading-relaxed">{ind.descricao}</p>}
                  {ind.criterios.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1 text-ink-muted leading-relaxed">
                      {ind.criterios.map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}
