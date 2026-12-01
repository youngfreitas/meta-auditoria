import test from 'node:test';
import assert from 'node:assert/strict';
import { exigeConfirmacao, normalizarProducao } from './lancamento';

test('zeros à esquerda são ignorados', () => {
  assert.equal(normalizarProducao('088'), '88');
  assert.equal(normalizarProducao('0,88'), '88');
  assert.equal(normalizarProducao('000'), '0');
  assert.equal(normalizarProducao('100'), '100');
  assert.equal(normalizarProducao(''), '');
});

test('confirmação só ao mudar um valor já preenchido', () => {
  assert.equal(exigeConfirmacao(null, 5), false);
  assert.equal(exigeConfirmacao(0, 5), false);
  assert.equal(exigeConfirmacao(88, 88), false);
  assert.equal(exigeConfirmacao(88, 90), true);
  assert.equal(exigeConfirmacao(88, null), true);
});
