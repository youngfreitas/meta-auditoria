import test from 'node:test';
import assert from 'node:assert/strict';
import { periodoEncerrado, situacaoAtividade } from './situacao';

const e = (o: Partial<Parameters<typeof situacaoAtividade>[0]>) => ({ metaMensal: 160, quantidadeReferencia: 40, producaoMensal: 0, encerrado: false, ...o });

test('sem quantidade de referência ou meta zero: sem meta numérica', () => {
  assert.equal(situacaoAtividade(e({ quantidadeReferencia: null, metaMensal: 0 })), 'sem_meta');
  assert.equal(situacaoAtividade(e({ metaMensal: 0, encerrado: true })), 'sem_meta');
});
test('período aberto e abaixo da meta: em andamento', () => {
  assert.equal(situacaoAtividade(e({})), 'em_andamento');
  assert.equal(situacaoAtividade(e({ producaoMensal: 40 })), 'em_andamento');
});
test('período encerrado e abaixo da meta: não atingida (mesmo sem lançamento)', () => {
  assert.equal(situacaoAtividade(e({ encerrado: true })), 'nao_atingida');
  assert.equal(situacaoAtividade(e({ producaoMensal: 40, encerrado: true })), 'nao_atingida');
});
test('produção >= meta: atingida', () => {
  assert.equal(situacaoAtividade(e({ producaoMensal: 160 })), 'atingida');
  assert.equal(situacaoAtividade(e({ producaoMensal: 200, encerrado: true })), 'atingida');
});
test('período só encerra depois da data final', () => {
  assert.equal(periodoEncerrado('2026-11-30', '2026-12-01'), true);
  assert.equal(periodoEncerrado('2026-12-01', '2026-12-01'), false);
  assert.equal(periodoEncerrado(undefined, '2026-12-01'), false);
});
