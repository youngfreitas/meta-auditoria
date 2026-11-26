import test from 'node:test';
import assert from 'node:assert/strict';
import { casarLinhas, lerLinha, normalizarCnes, MOTIVO_UNIDADE, MOTIVO_PROFISSIONAL, MOTIVO_ATIVIDADE, MOTIVO_AMBIGUA, type AlvoMeta } from './importacao';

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

const alvosPec: AlvoMeta[] = [
  { meta_id: 'a1', vinculo_id: 'p1', profissional: 'João da Silva', unidade: 'UBS Centro', cnes: '0123456', cbo: '225125', atividade: 'Consultas agendadas', is_acs: false },
  { meta_id: 'a2', vinculo_id: 'p1', profissional: 'João da Silva', unidade: 'UBS Centro', cnes: '0123456', cbo: '225125', atividade: 'Consultas agendadas e demanda espontânea', is_acs: false },
  { meta_id: 'a3', vinculo_id: 'p2', profissional: 'João da Silva', unidade: 'UBS Centro', cnes: '0123456', cbo: '223293', atividade: 'Visita domiciliar', is_acs: false },
  { meta_id: 'a4', vinculo_id: 'p3', profissional: 'João da Silva', unidade: 'UBS Centro', cnes: '0123456', cbo: '999999', atividade: 'Visita domiciliar', is_acs: false },
];
const pec = (o: Record<string, any>) => lerLinha({ unidade: 'NOME DO PEC', cnes: '123456', cbo: '', profissional: 'JOAO DA SILVA', atividade: 'Consultas agendadas', semana_1: '3', semana_2: '', semana_3: '', semana_4: '1', total_mes: '4', ...o }, 0);

test('formato PEC casa pelo CNES mesmo com nome de unidade diferente', () => {
  const r = casarLinhas([pec({})], alvosPec);
  assert.deepEqual(r.updates, [{ vinculo_meta_id: 'a1', semana: 1, quantidade: 3 }, { vinculo_meta_id: 'a1', semana: 4, quantidade: 1 }]);
});

test('linhas repetidas na mesma meta somam por semana', () => {
  const r = casarLinhas([pec({}), pec({ semana_1: '2', semana_4: '' })], alvosPec);
  assert.deepEqual(r.updates, [{ vinculo_meta_id: 'a1', semana: 1, quantidade: 5 }, { vinculo_meta_id: 'a1', semana: 4, quantidade: 1 }]);
});

test('nome exato tem preferência sobre substring', () => {
  const r = casarLinhas([pec({ atividade: 'consultas AGENDADAS' })], alvosPec);
  assert.equal(r.updates[0].vinculo_meta_id, 'a1');
});

test('CBO desempata quando há dois candidatos', () => {
  const l = pec({ atividade: 'Visita domiciliar' });
  assert.equal(casarLinhas([l], alvosPec).semCorrespondencia.length, 1);
  const r = casarLinhas([pec({ atividade: 'Visita domiciliar', cbo: '223293' })], alvosPec);
  assert.equal(r.updates[0].vinculo_meta_id, 'a3');
});

test('motivo da não correspondência vem preenchido', () => {
  const u = pec({ cnes: '999' }); const p = pec({ profissional: 'Fulano' }); const a = pec({ atividade: 'Outra coisa' });
  const amb = pec({ atividade: 'Visita domiciliar' });
  const r = casarLinhas([u, p, a, amb].map((l, i) => ({ ...l, linha: i + 2 })), alvosPec);
  assert.deepEqual(Object.values(r.motivos), [MOTIVO_UNIDADE, MOTIVO_PROFISSIONAL, MOTIVO_ATIVIDADE, MOTIVO_AMBIGUA]);
});

test('CNES é normalizado e colunas informativas são lidas', () => {
  assert.equal(normalizarCnes('123456'), '0123456');
  assert.equal(pec({}).cnes, '0123456');
  const l = pec({ de_cid_z760_z01: '4', de_ciap_a98: '2' });
  assert.equal(l.deCidZ760Z01, 4); assert.equal(l.deCiapA98, 2);
});
