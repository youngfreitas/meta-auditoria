/** Situação de uma atividade no mês, como na coluna "Situação" das planilhas. */
export type SituacaoAtividade = 'atingida' | 'nao_atingida' | 'em_andamento' | 'sem_meta';

export interface EntradaSituacao {
  metaMensal: number;
  quantidadeReferencia: number | null;
  producaoMensal: number;
  /** O período já terminou (ver periodoEncerrado). */
  encerrado: boolean;
}

/** Um período termina no dia seguinte à sua data final. Datas em AAAA-MM-DD. */
export function periodoEncerrado(dataFim: string | undefined, hoje: string): boolean {
  return !!dataFim && dataFim < hoje;
}

/**
 * - sem meta numérica: atividade sem quantidade de referência (ou meta 0);
 * - atingida: produção >= meta;
 * - em andamento: abaixo da meta, com o período ainda em aberto;
 * - não atingida: período terminado e produção abaixo da meta (inclusive sem lançamento).
 */
export function situacaoAtividade(e: EntradaSituacao): SituacaoAtividade {
  if (e.quantidadeReferencia === null || e.quantidadeReferencia === undefined || !(e.metaMensal > 0)) return 'sem_meta';
  if (e.producaoMensal >= e.metaMensal) return 'atingida';
  return e.encerrado ? 'nao_atingida' : 'em_andamento';
}

export const ROTULO_SITUACAO: Record<SituacaoAtividade, string> = {
  atingida: 'Atingida',
  nao_atingida: 'Não atingida',
  em_andamento: 'Em andamento',
  sem_meta: 'Sem meta numérica',
};
