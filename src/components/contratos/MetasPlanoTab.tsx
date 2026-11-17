import { useMemo, useState } from 'react';
import { Briefcase, ChevronDown, ChevronRight, Plus, Trash2, Users } from 'lucide-react';
import type { Contract, MetaModelo, MetaModeloItem } from '../../types';
import { nomeDoServico } from '../../domain/planoTrabalho';

export const formatarData = (iso?: string | null) => {
  if (!iso) return null;
  const [a, m, d] = iso.split('-');
  return a && m && d ? `${d}/${m}/${a}` : null;
};

/** Rótulo da versão: "Contrato original" ou "1º Aditivo — a partir de 10/07/2026". */
export const rotuloVersao = (m: MetaModelo) => {
  const inicio = formatarData(m.vigencia_inicio);
  return inicio ? `${m.versao} — a partir de ${inicio}` : m.versao;
};

/** Seletor de versão do plano (original / aditivo). */
export function SeletorVersao({ modelos, valor, onChange }: { modelos: MetaModelo[]; valor: string; onChange: (id: string) => void }) {
  if (modelos.length < 2) return null;
  return (
    <div role="tablist" aria-label="Versão do plano de trabalho" className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-surface-sunken border border-line">
      {modelos.map((m) => (
        <button
          key={m.id}
          role="tab"
          aria-selected={m.id === valor}
          onClick={() => onChange(m.id)}
          className={`px-3 py-1.5 text-xs font-bold rounded-full transition ${m.id === valor ? 'bg-primary text-on-primary shadow-sm' : 'text-ink-muted hover:text-ink'}`}
        >
          {rotuloVersao(m)}
        </button>
      ))}
    </div>
  );
}

interface Props {
  contract: Contract;
  modeloId: string;
  onModelo: (id: string) => void;
  onAdicionar: (modeloId: string) => void;
  onExcluir: (metaId: string) => void;
}

function agrupar(itens: MetaModeloItem[]) {
  // lote → serviço → itens (na ordem de aparição)
  const lotes = new Map<string, Map<string, MetaModeloItem[]>>();
  for (const it of itens) {
    const lote = it.lote_id || 'sem-lote';
    const serv = it.servico || 'sem-servico';
    if (!lotes.has(lote)) lotes.set(lote, new Map());
    const m = lotes.get(lote)!;
    if (!m.has(serv)) m.set(serv, []);
    m.get(serv)!.push(it);
  }
  return [...lotes.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function quantidade(it: MetaModeloItem) {
  return it.quantidade_referencia !== null && it.quantidade_referencia !== undefined ? it.quantidade_referencia.toLocaleString('pt-BR') : 'Sem cota';
}

export function MetasPlanoTab({ contract, modeloId, onModelo, onAdicionar, onExcluir }: Props) {
  const modelos = contract.modelos ?? [];
  const modelo = modelos.find((m) => m.id === modeloId) ?? modelos[modelos.length - 1];
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
  const grupos = useMemo(() => agrupar(modelo?.itens ?? []), [modelo]);
  const lotePorId = new Map((contract.lots ?? []).map((l) => [l.id, l]));

  if (!modelo) {
    return <div className="p-6 text-xs text-ink-subtle">Este contrato ainda não tem plano de trabalho cadastrado.</div>;
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
        <div className="space-y-2 min-w-0">
          <h3 className="text-sm font-bold text-ink">Metas Contratuais do Plano de Trabalho</h3>
          <p className="text-xs text-ink-muted">
            Atividades e cotas de referência por cargo, carga horária e serviço, aplicadas aos vínculos conforme a versão do plano vigente na competência.
          </p>
          <SeletorVersao modelos={modelos} valor={modelo.id} onChange={onModelo} />
          <p className="text-xs text-ink-muted max-w-3xl">
            {modelo.descricao}
            {modelo.fonte_documento ? <span className="block mt-1 font-semibold">Fonte: {modelo.fonte_documento}</span> : null}
          </p>
        </div>
        <button
          onClick={() => onAdicionar(modelo.id)}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-on-primary bg-primary hover:bg-primary-hover rounded-full transition shadow-sm shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Adicionar Meta a esta Versão</span>
        </button>
      </div>

      {grupos.length === 0 && <div className="p-6 text-center text-xs text-ink-subtle border border-line rounded-md">Nenhuma meta cadastrada nesta versão.</div>}

      {grupos.map(([loteId, servicos]) => {
        const lote = lotePorId.get(loteId);
        return (
          <section key={loteId} className="space-y-3">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-accent-ink">
              {lote ? `Lote ${lote.numero} — ${lote.area}` : 'Metas sem lote'}
            </h4>
            {[...servicos.entries()].map(([servico, itens]) => {
              const chave = `${modelo.id}|${loteId}|${servico}`;
              const aberto = abertos[chave] ?? true;
              return (
                <div key={chave} className="border border-line rounded-md overflow-hidden">
                  <button
                    onClick={() => setAbertos({ ...abertos, [chave]: !aberto })}
                    aria-expanded={aberto}
                    className="w-full flex items-center gap-2 px-3 py-2 bg-surface-sunken text-left text-xs font-bold text-ink"
                  >
                    {aberto ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    <span>{servico === 'sem-servico' ? 'Metas sem serviço definido' : nomeDoServico(servico)}</span>
                    <span className="ml-auto px-1.5 rounded-full bg-line text-[10px]">{itens.length}</span>
                  </button>
                  {aberto && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-ink-muted border-b border-line">
                          <tr>
                            <th className="p-2.5 font-semibold">Cargo / Equipe</th>
                            <th className="p-2.5 font-semibold text-right">CH</th>
                            <th className="p-2.5 font-semibold">Atividade</th>
                            <th className="p-2.5 font-semibold text-right">Qtd.</th>
                            <th className="p-2.5 font-semibold">Periodicidade</th>
                            <th className="p-2.5 font-semibold">Unidade</th>
                            <th className="p-2.5 font-semibold">Fonte</th>
                            <th className="p-2.5 font-semibold text-center">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line text-ink">
                          {itens.map((meta) => <LinhaMeta key={meta.id} meta={meta} onExcluir={onExcluir} />)}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

function LinhaMeta({ meta, onExcluir }: { meta: MetaModeloItem; onExcluir: (id: string) => void }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <tr className={`hover:bg-surface-sunken/50 transition ${meta.is_total_resumo ? 'bg-surface-sunken/40 font-semibold' : ''}`}>
        <td className="p-2.5">
          {meta.cargo_nome ? (
            <span className="inline-flex items-center gap-1"><Briefcase className="w-3 h-3 text-ink-subtle" />{meta.cargo_nome}</span>
          ) : meta.tipo_equipe ? (
            <span className="inline-flex items-center gap-1 text-accent-ink bg-accent-soft px-2 py-0.5 rounded text-[11px] font-bold"><Users className="w-3 h-3" />Equipe {meta.tipo_equipe}</span>
          ) : (
            <span className="text-ink-muted">Serviço</span>
          )}
        </td>
        <td className="p-2.5 text-right font-mono whitespace-nowrap">{meta.carga_horaria_ref ? `${meta.carga_horaria_ref} h` : '—'}</td>
        <td className="p-2.5">
          {meta.descricao_atividade}
          {meta.is_total_resumo ? <span className="ml-1.5 px-1.5 py-0.5 rounded bg-line text-[10px] font-bold uppercase">Total do plano</span> : null}
          {meta.observacao && (
            <button onClick={() => setAberta(!aberta)} aria-expanded={aberta} className="ml-2 text-accent-ink font-bold hover:underline">
              {aberta ? 'ocultar texto' : 'texto do plano'}
            </button>
          )}
        </td>
        <td className="p-2.5 text-right font-mono font-bold text-success whitespace-nowrap">{quantidade(meta)}</td>
        <td className="p-2.5 capitalize text-ink-muted">{meta.periodicidade}</td>
        <td className="p-2.5 text-ink-muted">{meta.unidade_medida || '—'}</td>
        <td className="p-2.5 text-ink-muted whitespace-nowrap">{meta.fonte_pagina || '—'}</td>
        <td className="p-2.5 text-center">
          <button onClick={() => onExcluir(meta.id)} className="p-1 text-danger hover:bg-danger-soft rounded transition" title="Excluir meta do plano">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </td>
      </tr>
      {aberta && meta.observacao && (
        <tr className="bg-surface-sunken/30">
          <td colSpan={8} className="p-3 text-xs text-ink-muted whitespace-pre-wrap leading-relaxed">{meta.observacao}</td>
        </tr>
      )}
    </>
  );
}
