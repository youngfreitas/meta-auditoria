import test from 'node:test';
import assert from 'node:assert/strict';
import { impressaoDoArquivo } from './impressaoArquivo';

test('mesmo conteúdo gera a mesma impressão, mesmo com ordem e tipos diferentes', () => {
  const a = impressaoDoArquivo([{ nome: 'Ana', s1: '3' }, { nome: 'Bia', s1: '5' }]);
  const b = impressaoDoArquivo([{ s1: 5, nome: 'Bia' }, { s1: 3, nome: 'Ana ' }]);
  assert.equal(a, b);
});

test('um valor alterado muda a impressão', () => {
  assert.notEqual(impressaoDoArquivo([{ nome: 'Ana', s1: 3 }]), impressaoDoArquivo([{ nome: 'Ana', s1: 4 }]));
});
