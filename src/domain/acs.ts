/** CBO do Agente Comunitário de Saúde: único cargo que usa população vinculada. */
export const CBO_ACS = '515105';

export function isCargoAcs(cbo?: string | null): boolean {
  return String(cbo ?? '').trim() === CBO_ACS;
}
