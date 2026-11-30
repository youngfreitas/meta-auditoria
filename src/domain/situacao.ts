/** Situação de uma atividade no mês, como na coluna "Situação" das planilhas. */
export type SituacaoAtividade = 'atingida' | 'nao_atingida' | 'em_andamento' | 'sem_lancamento' | 'sem_meta';

export interface EntradaSituacao {
  metaMensal: number;
  quantidadeReferencia: number | null;
  /** Produção de cada semana; null/undefined = semana ainda não lançada (0 é lançamento). */
  producoes: (number | null | undefined)[];
  producaoMensal: number;
}

/**
 * - sem meta numérica: atividade sem quantidade de referência (ou meta 0);
 * - sem lançamento: nenhuma semana lançada;
 * - atingida: produção do mês >= meta;
 * - não atingida: todas as semanas lançadas e produção abaixo da meta;
 * - em andamento: lançou parte das semanas e ainda abaixo da meta.
 */
export function situacaoAtividade(e: EntradaSituacao): SituacaoAtividade {
  if (e.quantidadeReferencia === null || e.quantidadeReferencia === undefined || !(e.metaMensal > 0)) return 'sem_meta';
  const lancadas = e.producoes.filter((p) => p !== null && p !== undefined).length;
  if (lancadas === 0) return 'sem_lancamento';
  if (e.producaoMensal >= e.metaMensal) return 'atingida';
  return lancadas === e.producoes.length ? 'nao_atingida' : 'em_andamento';
}

export const ROTULO_SITUACAO: Record<SituacaoAtividade, string> = {
  atingida: 'Atingida',
  nao_atingida: 'Não atingida',
  em_andamento: 'Em andamento',
  sem_lancamento: 'Sem lançamento',
  sem_meta: 'Sem meta numérica',
};
