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

export interface SemanaCalculada {
  /** Meta projetada da semana (teto do saldo restante dividido pelas semanas que faltam). */
  meta: number;
  producao: number | null;
}

export interface RedistribuicaoResultado {
  metaMensal: number;
  semanas: SemanaCalculada[];
  producaoMensal: number;
  faltaCumprir: number;
  cumprimentoPercentual: number | null;
  excedente: number;
}

const limpar = (p: number | null | undefined): number | null =>
  p === undefined || p === null || Number.isNaN(p) ? null : Math.max(0, Math.round(p));

/**
 * Algoritmo autoritativo de projeção e redistribuição, para N semanas (N >= 1):
 *
 * saldoProjetado = metaMensal
 * para i de 0 até N-1:
 *     periodosRestantes = N - i
 *     metaProjetada[i] = teto(max(saldoProjetado, 0) / periodosRestantes)
 *     se producao[i] foi informada (não null/undefined), inclusive zero: saldo -= producao[i]
 *     senão: saldo -= metaProjetada[i]
 */
export function calculateRedistributionN(metaMensalBruta: number, producoesBrutas: (number | null | undefined)[]): RedistribuicaoResultado {
  const metaMensal = Math.max(0, Math.round(metaMensalBruta || 0));
  const producoes = producoesBrutas.map(limpar);
  const n = producoes.length;
  let saldo = metaMensal;
  const semanas: SemanaCalculada[] = [];
  for (let i = 0; i < n; i++) {
    const meta = Math.ceil(Math.max(saldo, 0) / (n - i));
    const prod = producoes[i];
    semanas.push({ meta, producao: prod });
    saldo -= prod !== null ? prod : meta;
  }
  const producaoMensal = producoes.reduce<number>((acc, p) => (p !== null ? acc + p : acc), 0);
  return {
    metaMensal,
    semanas,
    producaoMensal,
    faltaCumprir: Math.max(metaMensal - producaoMensal, 0),
    cumprimentoPercentual: metaMensal > 0 ? (producaoMensal / metaMensal) * 100 : null,
    excedente: Math.max(producaoMensal - metaMensal, 0),
  };
}

/** Versão de 4 semanas (campos S1..S4), mantida para compatibilidade. */
export function calculateRedistribution(input: WeekProductionInput): WeekProjectionResult {
  const r = calculateRedistributionN(input.metaMensal, [input.producaoS1, input.producaoS2, input.producaoS3, input.producaoS4]);
  const [a, b, c, d] = r.semanas;
  return {
    metaMensal: r.metaMensal,
    metaS1: a.meta, producaoS1: a.producao,
    metaS2: b.meta, producaoS2: b.producao,
    metaS3: c.meta, producaoS3: c.producao,
    metaS4: d.meta, producaoS4: d.producao,
    producaoMensal: r.producaoMensal,
    faltaCumprir: r.faltaCumprir,
    cumprimentoPercentual: r.cumprimentoPercentual,
    excedente: r.excedente,
  };
}

export interface PeriodoSemana { numero: number; data_inicio: string; data_fim: string }

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Semanas pré-preenchidas de um mês: 1–7, 8–14, 15–21 e 22–último dia (datas ISO). */
export function semanasPadrao(ano: number, mes: number): PeriodoSemana[] {
  return getMonthPeriods(ano, mes).map((p) => ({ numero: p.semana, data_inicio: iso(ano, mes, p.startDay), data_fim: iso(ano, mes, p.endDay) }));
}

/** Valida as semanas de uma competência: ao menos uma, datas válidas dentro do mês, em ordem e sem sobreposição. */
export function validarSemanas(ano: number, mes: number, semanas: { data_inicio: string; data_fim: string }[]): string | null {
  if (!Array.isArray(semanas) || semanas.length === 0) return 'Informe ao menos uma semana.';
  const primeiro = iso(ano, mes, 1);
  const ultimo = iso(ano, mes, new Date(ano, mes, 0).getDate());
  let anteriorFim = '';
  for (let i = 0; i < semanas.length; i++) {
    const { data_inicio: ini, data_fim: fim } = semanas[i];
    const ok = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
    if (!ok(ini) || !ok(fim)) return `Semana ${i + 1}: datas inválidas.`;
    if (ini > fim) return `Semana ${i + 1}: a data inicial é posterior à final.`;
    if (ini < primeiro || fim > ultimo) return `Semana ${i + 1}: as datas devem estar dentro do mês da competência.`;
    if (anteriorFim && ini <= anteriorFim) return `Semana ${i + 1}: sobrepõe ou antecede a semana anterior.`;
    anteriorFim = fim;
  }
  return null;
}
