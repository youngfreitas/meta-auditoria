import type { UnidadeQuadro } from '../types';

export type SituacaoResumo = 'cumpriu' | 'nao_cumpriu' | 'em_andamento' | 'sem_meta';

export const ROTULO_RESUMO: Record<SituacaoResumo, string> = {
  cumpriu: 'Cumpriu',
  nao_cumpriu: 'Não cumpriu',
  em_andamento: 'Em andamento',
  sem_meta: 'Sem meta numérica',
};

/** Soma de metas. O excedente de uma meta não compensa a falta de outra. */
export interface Totais {
  metas: number;
  atingidas: number;
  meta: number;
  produzido: number;
  falta: number;
  /** Parte da meta já cumprida (0–100); só é 100 quando nada falta. */
  pct: number;
  situacao: SituacaoResumo;
}

export interface AtividadeResumo { id: string; descricao: string; cargo: string; meta: number; produzido: number; falta: number }
export interface ProfissionalResumo extends Totais { id: string; nome: string; atividades: AtividadeResumo[] }
export interface UnidadeResumo extends Totais { id: string; nome: string; profissionais: ProfissionalResumo[] }

export const percentualCumprido = (meta: number, falta: number) => (meta > 0 ? Math.floor(((meta - falta) / meta) * 100) : 0);

function totalizar(atividades: AtividadeResumo[], encerrado: boolean): Totais {
  const soma = (f: (a: AtividadeResumo) => number) => atividades.reduce((t, a) => t + f(a), 0);
  const meta = soma((a) => a.meta);
  const falta = soma((a) => a.falta);
  return {
    metas: atividades.length,
    atingidas: atividades.filter((a) => a.falta === 0).length,
    meta, produzido: soma((a) => a.produzido), falta,
    pct: percentualCumprido(meta, falta),
    situacao: !atividades.length ? 'sem_meta' : falta === 0 ? 'cumpriu' : encerrado ? 'nao_cumpriu' : 'em_andamento',
  };
}

/** Resume o quadro por unidade e profissional; opcionalmente só um profissional. */
export function resumirCumprimento(unidades: UnidadeQuadro[], encerrado: boolean, profissionalId = '') {
  const lista: UnidadeResumo[] = [];
  for (const u of unidades) {
    const pessoas = new Map<string, { nome: string; atividades: AtividadeResumo[] }>();
    for (const c of u.cargos) for (const p of c.profissionais) {
      if (profissionalId && p.professional_id !== profissionalId) continue;
      const pessoa = pessoas.get(p.professional_id) ?? { nome: p.nome_completo, atividades: [] };
      for (const a of p.atividades) {
        if (a.is_total_resumo === 1 || a.quantidade_referencia == null || !(a.meta_mensal > 0)) continue;
        pessoa.atividades.push({ id: a.id, descricao: a.descricao_atividade, cargo: c.cargo_nome, meta: a.meta_mensal,
          produzido: a.producaoMensal, falta: Math.max(0, a.meta_mensal - a.producaoMensal) });
      }
      pessoas.set(p.professional_id, pessoa);
    }
    if (!pessoas.size) continue;
    const profissionais = [...pessoas].map(([id, p]) => ({ id, nome: p.nome, atividades: p.atividades, ...totalizar(p.atividades, encerrado) }))
      .sort((a, b) => b.falta - a.falta || a.nome.localeCompare(b.nome, 'pt-BR'));
    lista.push({ id: u.id, nome: u.nome, profissionais, ...totalizar(profissionais.flatMap((p) => p.atividades), encerrado) });
  }
  // Quem está mais longe da meta aparece primeiro.
  lista.sort((a, b) => Number(a.situacao === 'sem_meta') - Number(b.situacao === 'sem_meta') || a.pct - b.pct || a.nome.localeCompare(b.nome, 'pt-BR'));
  return { unidades: lista, total: totalizar(lista.flatMap((u) => u.profissionais.flatMap((p) => p.atividades)), encerrado) };
}
