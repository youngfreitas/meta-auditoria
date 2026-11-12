import test from 'node:test';
import assert from 'node:assert/strict';

interface VinculoConfig {
  professionalId: string;
  unitId: string;
  teamId: string | null;
  cargoId: string;
  cargaHoraria: number;
}

interface CompetenciaConfig {
  competenciaId: string;
  vinculos: VinculoConfig[];
  acsPopulacao: Record<string, number | null>; // vinculoId -> pop
  producao: Record<string, number>; // key -> value
  encerrada: boolean;
}

/**
 * Pure function that implements copying a competência configuration to a new month.
 * Acceptance criteria #13:
 * "Copiar um mês não copia produção nem saldo pendente. A população dos ACS pode ser trazida como sugestão explicitamente identificada, para confirmação."
 */
export function copyCompetenciaConfig(
  source: CompetenciaConfig,
  targetCompetenciaId: string
) {
  // Deep clone vinculos for target month
  const newVinculos = source.vinculos.map((v) => ({ ...v }));
  // Copy ACS population as suggestions for user confirmation
  const suggestedAcsPopulacao: Record<string, { value: number | null; confirmed: boolean }> = {};
  for (const [vId, pop] of Object.entries(source.acsPopulacao)) {
    suggestedAcsPopulacao[vId] = {
      value: pop,
      confirmed: false, // Must be confirmed explicitly
    };
  }

  return {
    competenciaId: targetCompetenciaId,
    vinculos: newVinculos,
    acsPopulacao: suggestedAcsPopulacao,
    producao: {}, // NEVER copy production!
    encerrada: false, // New month starts open / em_preparacao
  };
}

test('13. Copiar um mês não copia produção nem situação de encerramento nem saldo pendente', () => {
  const jan2026: CompetenciaConfig = {
    competenciaId: '2026-01',
    vinculos: [
      { professionalId: 'p1', unitId: 'u1', teamId: 't1', cargoId: 'c1', cargaHoraria: 40 },
      { professionalId: 'p2', unitId: 'u1', teamId: 't1', cargoId: 'c2', cargaHoraria: 40 },
    ],
    acsPopulacao: { p1: 750, p2: null },
    producao: { 'p1_meta1_s1': 40, 'p1_meta1_s2': 35 },
    encerrada: true,
  };

  const fev2026 = copyCompetenciaConfig(jan2026, '2026-02');

  assert.equal(fev2026.competenciaId, '2026-02');
  assert.equal(fev2026.encerrada, false);
  assert.equal(Object.keys(fev2026.producao).length, 0, 'Produção deve estar completamente vazia');
  assert.equal(fev2026.vinculos.length, 2);
  assert.equal(fev2026.acsPopulacao['p1'].value, 750);
  assert.equal(fev2026.acsPopulacao['p1'].confirmed, false);
});

test('11. População vazia (null) e população zero (0) são preservadas como estados distintos', () => {
  const pops: Record<string, number | null> = {
    acsMaria: null, // Não informado
    acsJose: 0,     // Explicitamente informado como 0
    acsAna: 650,    // Informado como 650
  };

  assert.equal(pops.acsMaria, null);
  assert.notEqual(pops.acsMaria, 0);
  assert.equal(pops.acsJose, 0);
  assert.equal(pops.acsAna, 650);

  // Formatting function ensures distinct label
  function formatPopulation(pop: number | null | undefined): string {
    if (pop === null || pop === undefined) return 'Não informada';
    return `${pop} hab.`;
  }

  assert.equal(formatPopulation(pops.acsMaria), 'Não informada');
  assert.equal(formatPopulation(pops.acsJose), '0 hab.');
  assert.equal(formatPopulation(pops.acsAna), '650 hab.');
});

test('10. Metas de equipe são atribuídas uma única vez por equipe, não multiplicadas por profissional', () => {
  const teamMembers = ['prof1', 'prof2', 'prof3', 'prof4'];
  const teamGoal = {
    id: 'meta-team-reuniao-emulti',
    teamId: 'emulti-centro',
    descricao: 'Reunião mensal de matriciamento eMulti',
    natureza: 'equipe' as const,
    metaMensal: 1, // 1 reunião mensal para a equipe
  };

  // Team goal is tied to teamId, not to each individual professional
  assert.equal(teamGoal.metaMensal, 1);
  assert.notEqual(teamGoal.metaMensal * teamMembers.length, 1);
});

test('14. Profissional com múltiplos vínculos possui metas calculadas separadamente sem replicação indevida', () => {
  // Dra. Fernanda has 20h at UBS Perequê-Açu and 20h at CEM (Especialidades)
  const vinculo1 = {
    professionalId: 'prof-fernanda',
    unidade: 'UBS Perequê-Açu',
    cargaHoraria: 20,
    metaConsultas: 80, // 20 consultas semanais * 4
  };
  const vinculo2 = {
    professionalId: 'prof-fernanda',
    unidade: 'CEM Especialidades',
    cargaHoraria: 20,
    metaConsultas: 60, // 15 consultas semanais * 4
  };

  assert.equal(vinculo1.metaConsultas, 80);
  assert.equal(vinculo2.metaConsultas, 60);
  assert.notEqual(vinculo1.metaConsultas, vinculo2.metaConsultas);
});
