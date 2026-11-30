/** Regras de composição de equipes. Funções puras (sem banco) para poderem ser testadas. */

export const TIPOS_EQUIPE = ['ESF', 'eAP', 'eMulti', 'Outra'] as const;
export type TipoEquipe = (typeof TIPOS_EQUIPE)[number];

export interface VinculoEquipe {
  id: string;
  competencia_id: string;
  professional_id: string;
  team_id?: string | null;
}

export interface ConsultaEquipe {
  competencia_id: string;
  professional_id: string;
  /** Equipe que o vínculo vai ocupar. */
  team_id: string;
  /** Vínculo que está sendo gravado (ignorado na comparação). */
  vinculo_id?: string;
}

/**
 * Cada profissional fica em UMA equipe por competência. Devolve o vínculo do mesmo profissional, na mesma
 * competência, que já está em OUTRA equipe, ou `null` quando não há conflito.
 */
export function equipeConflitante<T extends VinculoEquipe>(vinculos: T[], q: ConsultaEquipe): T | null {
  return vinculos.find((v) =>
    v.id !== q.vinculo_id
    && v.competencia_id === q.competencia_id
    && v.professional_id === q.professional_id
    && !!v.team_id
    && v.team_id !== q.team_id,
  ) ?? null;
}
