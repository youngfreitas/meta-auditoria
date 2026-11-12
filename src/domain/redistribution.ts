/**
 * Domain service for 4-week health production tracking and automatic balance redistribution.
 * Secretaría Municipal de Saúde de Ubatuba - Regras de Domínio
 */

export interface WeekProductionInput {
  metaMensal: number;
  producaoS1: number | null | undefined;
  producaoS2: number | null | undefined;
  producaoS3: number | null | undefined;
  producaoS4: number | null | undefined;
}

export interface WeekProjectionResult {
  metaMensal: number;
  metaS1: number;
  producaoS1: number | null;
  metaS2: number;
  producaoS2: number | null;
  metaS3: number;
  producaoS3: number | null;
  metaS4: number;
  producaoS4: number | null;
  producaoMensal: number;
  faltaCumprir: number;
  cumprimentoPercentual: number | null; // e.g. 100 for 100%, can be > 100
  excedente: number;
}

/**
 * Calculates calendar days for the 4 conventional monitoring periods of any month:
 * - Semana 1: dias 1 a 7
 * - Semana 2: dias 8 a 14
 * - Semana 3: dias 15 a 21
 * - Semana 4: dia 22 até o último dia do mês (incluindo fev e bissextos)
 */
export function getMonthPeriods(year: number, month1Indexed: number) {
  const lastDay = new Date(year, month1Indexed, 0).getDate();
  return [
    { semana: 1, label: 'Semana 1', startDay: 1, endDay: 7, daysCount: 7 },
    { semana: 2, label: 'Semana 2', startDay: 8, endDay: 14, daysCount: 7 },
    { semana: 3, label: 'Semana 3', startDay: 15, endDay: 21, daysCount: 7 },
    { semana: 4, label: 'Semana 4', startDay: 22, endDay: lastDay, daysCount: lastDay - 21 },
  ];
}

/**
 * Converts reference target to monthly target:
 * - Weekly target: monthly = weekly * 4
 * - Monthly target: monthly = monthly
 * - Undefined/null target: returns null (sem quota automática)
 */
export function calculateMonthlyTarget(
  referencia: number | null | undefined,
  periodicidade: 'semanal' | 'mensal' | string
): number | null {
  if (referencia === null || referencia === undefined || isNaN(referencia)) {
    return null;
  }
  const cleanRef = Math.max(0, Math.round(referencia));
  if (periodicidade === 'semanal') {
    return cleanRef * 4;
  }
  return cleanRef;
}

/**
 * Executes the authoritative projection & redistribution algorithm as specified in Section 8:
 *
 * saldoProjetado = metaMensal
 * para i de 1 até 4:
 *     periodosRestantes = 5 - i
 *     metaProjetada[i] = teto(max(saldoProjetado, 0) / periodosRestantes)
 *     se producao[i] foi informada (não null/undefined), inclusive quando for zero:
 *         saldoProjetado -= producao[i]
 *     senão:
 *         saldoProjetado -= metaProjetada[i]
 */
export function calculateRedistribution(input: WeekProductionInput): WeekProjectionResult {
  const metaMensal = Math.max(0, Math.round(input.metaMensal || 0));
  const producoes = [
    input.producaoS1 !== undefined && input.producaoS1 !== null ? Math.max(0, Math.round(input.producaoS1)) : null,
    input.producaoS2 !== undefined && input.producaoS2 !== null ? Math.max(0, Math.round(input.producaoS2)) : null,
    input.producaoS3 !== undefined && input.producaoS3 !== null ? Math.max(0, Math.round(input.producaoS3)) : null,
    input.producaoS4 !== undefined && input.producaoS4 !== null ? Math.max(0, Math.round(input.producaoS4)) : null,
  ];

  let saldoProjetado = metaMensal;
  const metasProjetadas: number[] = [0, 0, 0, 0];

  for (let i = 0; i < 4; i++) {
    const periodosRestantes = 4 - i; // 4, 3, 2, 1
    const metaProj = Math.ceil(Math.max(saldoProjetado, 0) / periodosRestantes);
    metasProjetadas[i] = metaProj;

    const prod = producoes[i];
    if (prod !== null) {
      saldoProjetado -= prod;
    } else {
      saldoProjetado -= metaProj;
    }
  }

  // Monthly summary metrics:
  // producaoMensal = soma apenas das producoes efetivamente informadas
  const producaoMensal = producoes.reduce<number>((acc, p) => (p !== null ? acc + p : acc), 0);
  const faltaCumprir = Math.max(metaMensal - producaoMensal, 0);
  const excedente = Math.max(producaoMensal - metaMensal, 0);

  // cumprimento = producaoMensal / metaMensal, quando a meta for positiva
  const cumprimentoPercentual = metaMensal > 0 ? (producaoMensal / metaMensal) * 100 : null;

  return {
    metaMensal,
    metaS1: metasProjetadas[0],
    producaoS1: producoes[0],
    metaS2: metasProjetadas[1],
    producaoS2: producoes[1],
    metaS3: metasProjetadas[2],
    producaoS3: producoes[2],
    metaS4: metasProjetadas[3],
    producaoS4: producoes[3],
    producaoMensal,
    faltaCumprir,
    cumprimentoPercentual,
    excedente,
  };
}
