import test from 'node:test';
import assert from 'node:assert/strict';
import { casarLinhas, lerLinha, type AlvoMeta } from './importacao';

const alvos: AlvoMeta[] = [
  { meta_id: 'm1', vinculo_id: 'v1', profissional: 'Ana Souza', unidade: 'UBS Centro', atividade: 'Visita domiciliar', is_acs: true },
  { meta_id: 'm2', vinculo_id: 'v2', profissional: 'Ana Souza', unidade: 'UBS Norte', atividade: 'Visita domiciliar', is_acs: true },
];

test('lê o modelo oficial e liga pelo código', () => {
  const l = lerLinha({ 'Código (não alterar)': 'm2', 'Produção S1': 10, 'Produção S2': '', 'Produção S3': '7', 'População vinculada (ACS)': 650 }, 0);
  assert.deepEqual(l.erros, []);
  const r = casarLinhas([l], alvos);
  assert.deepEqual(r.updates, [{ vinculo_meta_id: 'm2', semana: 1, quantidade: 10 }, { vinculo_meta_id: 'm2', semana: 3, quantidade: 7 }]);
  assert.deepEqual(r.populacoes, [{ vinculo_id: 'v2', populacao: 650 }]);
});

test('sem código: exige profissional + unidade quando há ambiguidade', () => {
  const ambigua = lerLinha({ Profissional: 'ana souza', Atividade: 'visita domiciliar', 'Produção S1': 5 }, 0);
  assert.equal(casarLinhas([ambigua], alvos).semCorrespondencia.length, 1);
  const ok = lerLinha({ Profissional: 'Ana Souza', Unidade: 'UBS Norte', Atividade: 'Visita', 'Produção S1': 5 }, 0);
  assert.equal(casarLinhas([ok], alvos).updates[0].vinculo_meta_id, 'm2');
});

test('branco não altera e zero é zero; valores inválidos geram erro', () => {
  const l = lerLinha({ 'Código': 'm1', 'Produção S1': 0, 'Produção S2': '' }, 0);
  assert.deepEqual(casarLinhas([l], alvos).updates, [{ vinculo_meta_id: 'm1', semana: 1, quantidade: 0 }]);
  assert.equal(lerLinha({ 'Código': 'm1', 'Produção S1': 'abc' }, 0).erros.length, 1);
  assert.equal(lerLinha({ 'Código': 'm1', 'Produção S1': -3 }, 0).erros.length, 1);
  assert.equal(lerLinha({ 'Produção S1': 3 }, 0).erros.length, 2);
});
