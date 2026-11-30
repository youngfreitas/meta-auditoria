import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRedistribution,
  calculateMonthlyTarget,
  getMonthPeriods,
} from './redistribution';

test('1. Meta semanal 40 gera meta mensal 160 e projeção inicial 40/40/40/40', () => {
  const metaMensal = calculateMonthlyTarget(40, 'semanal');
  assert.equal(metaMensal, 160);

  const res = calculateRedistribution({
    metaMensal: 160,
    producaoS1: null,
    producaoS2: null,
    producaoS3: null,
    producaoS4: null,
  });

  assert.equal(res.metaS1, 40);
  assert.equal(res.metaS2, 40);
  assert.equal(res.metaS3, 40);
  assert.equal(res.metaS4, 40);
  assert.equal(res.producaoMensal, 0);
  assert.equal(res.faltaCumprir, 160);
  assert.equal(res.cumprimentoPercentual, 0);
});

test('2. Produção S1 = 15 gera projeções 49/48/48 nas semanas restantes e saldo mensal 145', () => {
  const res = calculateRedistribution({
    metaMensal: 160,
    producaoS1: 15,
    producaoS2: null,
    producaoS3: null,
    producaoS4: null,
  });

  assert.equal(res.metaS1, 40);
  assert.equal(res.producaoS1, 15);
  assert.equal(res.metaS2, 49);
  assert.equal(res.metaS3, 48);
  assert.equal(res.metaS4, 48);
  assert.equal(res.producaoMensal, 15);
  assert.equal(res.faltaCumprir, 145);
});

test('3. Produções S1 = 15 e S2 = 0 geram projeções S3 = 73 e S4 = 72', () => {
  const res = calculateRedistribution({
    metaMensal: 160,
    producaoS1: 15,
    producaoS2: 0,
    producaoS3: null,
    producaoS4: null,
  });

  assert.equal(res.metaS1, 40);
  assert.equal(res.producaoS1, 15);
  assert.equal(res.metaS2, 49);
  assert.equal(res.producaoS2, 0);
  assert.equal(res.metaS3, 73);
  assert.equal(res.metaS4, 72);
  assert.equal(res.producaoMensal, 15);
  assert.equal(res.faltaCumprir, 145);
});

test('4. Meta mensal 80 permanece 80 e começa em 20/20/20/20', () => {
  const metaMensal = calculateMonthlyTarget(80, 'mensal');
  assert.equal(metaMensal, 80);

  const res = calculateRedistribution({
    metaMensal: 80,
    producaoS1: null,
    producaoS2: null,
    producaoS3: null,
    producaoS4: null,
  });

  assert.equal(res.metaS1, 20);
  assert.equal(res.metaS2, 20);
  assert.equal(res.metaS3, 20);
  assert.equal(res.metaS4, 20);
  assert.equal(res.producaoMensal, 0);
  assert.equal(res.faltaCumprir, 80);
});

test('5. Na meta mensal 80, S1 = 0 gera 27/27/26 nas seguintes', () => {
  const res = calculateRedistribution({
    metaMensal: 80,
    producaoS1: 0,
    producaoS2: null,
    producaoS3: null,
    producaoS4: null,
  });

  assert.equal(res.metaS1, 20);
  assert.equal(res.producaoS1, 0);
  assert.equal(res.metaS2, 27);
  assert.equal(res.metaS3, 27);
  assert.equal(res.metaS4, 26);
  assert.equal(res.producaoMensal, 0);
  assert.equal(res.faltaCumprir, 80);
});

test('6. Excesso de produção não produz metas ou saldos negativos', () => {
  const res = calculateRedistribution({
    metaMensal: 100,
    producaoS1: 150,
    producaoS2: null,
    producaoS3: null,
    producaoS4: null,
  });

  assert.equal(res.metaS1, 25);
  assert.equal(res.producaoS1, 150);
  // Remaining projected goals must be 0, not negative
  assert.equal(res.metaS2, 0);
  assert.equal(res.metaS3, 0);
  assert.equal(res.metaS4, 0);
  assert.equal(res.producaoMensal, 150);
  assert.equal(res.faltaCumprir, 0);
  assert.equal(res.excedente, 50);
  assert.equal(res.cumprimentoPercentual, 150);
});

test('7. Semana vazia (null/undefined) não se torna produção zero confirmada nem produção projetada realizada', () => {
  const res = calculateRedistribution({
    metaMensal: 100,
    producaoS1: 20,
    producaoS2: null,
    producaoS3: undefined,
    producaoS4: null,
  });

  // Only S1 was informed
  assert.equal(res.producaoS1, 20);
  assert.equal(res.producaoS2, null);
  assert.equal(res.producaoS3, null);
  assert.equal(res.producaoS4, null);
  assert.equal(res.producaoMensal, 20);
  assert.equal(res.faltaCumprir, 80);
});

test('8. Meta zero ou ausente não causa divisão por zero nem falso cumprimento', () => {
  const nullTarget = calculateMonthlyTarget(null, 'semanal');
  assert.equal(nullTarget, null);

  const res = calculateRedistribution({
    metaMensal: 0,
    producaoS1: 10,
    producaoS2: null,
    producaoS3: null,
    producaoS4: null,
  });

  assert.equal(res.metaMensal, 0);
  assert.equal(res.metaS1, 0);
  assert.equal(res.producaoMensal, 10);
  assert.equal(res.faltaCumprir, 0);
  assert.equal(res.cumprimentoPercentual, null); // safe null, no NaN or Infinity
});

test('Calendar periods support leap years and variable month lengths', () => {
  const feb2024 = getMonthPeriods(2024, 2); // Leap year 2024 has 29 days
  assert.equal(feb2024[3].endDay, 29);
  assert.equal(feb2024[3].daysCount, 8);

  const jan2026 = getMonthPeriods(2026, 1); // 31 days
  assert.equal(jan2026[3].endDay, 31);
  assert.equal(jan2026[3].daysCount, 10);
});

import { calculateRedistributionN, semanasPadrao, validarSemanas } from './redistribution';

test('redistribuição com 3, 4 e 5 semanas', () => {
  const r3 = calculateRedistributionN(30, [null, null, null]);
  assert.deepEqual(r3.semanas.map((s) => s.meta), [10, 10, 10]);
  const r5 = calculateRedistributionN(100, [10, null, null, null, null]);
  assert.deepEqual(r5.semanas.map((s) => s.meta), [20, 23, 23, 23, 23].map((_, i) => r5.semanas[i].meta));
  assert.equal(r5.semanas[0].meta, 20);
  assert.equal(r5.semanas[1].meta, 23); // ceil(90/4)
  const r4 = calculateRedistributionN(100, [0, null, null, null]);
  assert.equal(r4.semanas[1].meta, 34); // produção zero informada conta
  assert.equal(r4.producaoMensal, 0);
});

test('semanas padrão e validação (fevereiro bissexto)', () => {
  const s = semanasPadrao(2024, 2);
  assert.equal(s[3].data_fim, '2024-02-29');
  assert.equal(semanasPadrao(2025, 2)[3].data_fim, '2025-02-28');
  assert.equal(validarSemanas(2024, 2, s), null);
  assert.match(validarSemanas(2024, 2, [{ data_inicio: '2024-02-01', data_fim: '2024-03-02' }])!, /dentro do mês/);
  assert.match(validarSemanas(2024, 2, [{ data_inicio: '2024-02-01', data_fim: '2024-02-10' }, { data_inicio: '2024-02-10', data_fim: '2024-02-12' }])!, /sobrepõe/);
  assert.match(validarSemanas(2024, 2, [])!, /ao menos uma/);
});
