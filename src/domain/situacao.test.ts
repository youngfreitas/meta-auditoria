import test from 'node:test';
import assert from 'node:assert/strict';
import { situacaoAtividade } from './situacao';

const e = (o: Partial<Parameters<typeof situacaoAtividade>[0]>) => ({ metaMensal: 160, quantidadeReferencia: 40, producoes: [null, null, null, null], producaoMensal: 0, ...o });

test('sem quantidade de referência ou meta zero: sem meta numérica', () => {
  assert.equal(situacaoAtividade(e({ quantidadeReferencia: null, metaMensal: 0 })), 'sem_meta');
  assert.equal(situacaoAtividade(e({ metaMensal: 0 })), 'sem_meta');
});
test('nenhuma semana lançada: sem lançamento', () => {
  assert.equal(situacaoAtividade(e({})), 'sem_lancamento');
});
test('zero lançado em todas as semanas: não atingida', () => {
  assert.equal(situacaoAtividade(e({ producoes: [0, 0, 0, 0] })), 'nao_atingida');
});
test('parte das semanas lançada e abaixo da meta: em andamento', () => {
  assert.equal(situacaoAtividade(e({ producoes: [40, null, null, null], producaoMensal: 40 })), 'em_andamento');
});
test('produção >= meta: atingida (mesmo sem todas as semanas)', () => {
  assert.equal(situacaoAtividade(e({ producoes: [160, null, null, null], producaoMensal: 160 })), 'atingida');
});
