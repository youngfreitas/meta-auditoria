import test from 'node:test';
import assert from 'node:assert/strict';
import { casarLinhas, compararComAtual, lerLinha, MOTIVO_EMULTI, normalizarCnes, MOTIVO_UNIDADE, MOTIVO_PROFISSIONAL, MOTIVO_ATIVIDADE, MOTIVO_AMBIGUA, type AlvoMeta } from './importacao';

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

const alvosRegras: AlvoMeta[] = [
  { meta_id: 'e1', vinculo_id: 'x1', profissional: 'Bia Lima', unidade: 'eMulti Sul', atividade: 'Atuação eMulti', is_acs: false, emulti: true },
  { meta_id: 'u1', vinculo_id: 'x2', profissional: 'Caio Reis', unidade: 'UBS A', atividade: 'Consulta demanda espontânea', is_acs: false },
  { meta_id: 'u2', vinculo_id: 'x2', profissional: 'Caio Reis', unidade: 'UBS A', atividade: 'Procedimento de enfermagem', is_acs: false },
  { meta_id: 'u3', vinculo_id: 'x3', profissional: 'Duda Paz', unidade: 'UBS B', atividade: 'Auxílio em consultas agendadas', is_acs: false },
];
const linhaPec = (unidade: string, profissional: string, atividade: string, s1 = '2', idx = 0) => lerLinha({ unidade, profissional, atividade, semana_1: s1, total_mes: s1 }, idx);

test('PEC: traduz nomes de atividade', () => {
  const r = casarLinhas([linhaPec('UBS A', 'Caio Reis', 'Demanda espontânea'), linhaPec('UBS A', 'Caio Reis', 'Procedimentos de enfermagem')], alvosRegras);
  assert.deepEqual(r.updates.map((u) => u.vinculo_meta_id), ['u1', 'u2']);
});

test('PEC: eMulti soma as UBS e atividades na meta da equipe', () => {
  const r = casarLinhas([linhaPec('UBS A', 'Bia Lima', 'Atendimento individual', '3'), linhaPec('UBS B', 'Bia Lima', 'Ação intersetorial', '4')], alvosRegras);
  assert.deepEqual(r.updates, [{ vinculo_meta_id: 'e1', semana: 1, quantidade: 7 }]);
});

test('PEC: eMulti ignora unidade fora do sistema e quem não é da equipe', () => {
  const r = casarLinhas([linhaPec('CAPS', 'Bia Lima', 'Atendimento individual'), linhaPec('UBS A', 'Caio Reis', 'Atendimento individual', '2', 1)], alvosRegras);
  assert.equal(r.updates.length, 0);
  assert.deepEqual(Object.values(r.motivos), [MOTIVO_UNIDADE, MOTIVO_EMULTI]);
});

test('PEC: não casa atividade por aproximação', () => {
  const r = casarLinhas([linhaPec('UBS B', 'Duda Paz', 'Consultas agendadas')], alvosRegras);
  assert.deepEqual(Object.values(r.motivos), [MOTIVO_ATIVIDADE]);
});

test('compara com o lançado: novo, igual e diferente (zero conta como lançado)', () => {
  const u = [1, 2, 3].map((semana) => ({ vinculo_meta_id: 'm', semana, quantidade: 5 }));
  const c = compararComAtual(u, new Map([['m|2', 5], ['m|3', 0]]));
  assert.deepEqual([c.novos.length, c.iguais.length, c.diferentes.length], [0, 1, 2]);
});

test('meta divergente não recebe semanas soltas (evita contar em dobro)', () => {
  const u = [1, 4].map((semana) => ({ vinculo_meta_id: 'm', semana, quantidade: 5 })).concat({ vinculo_meta_id: 'n', semana: 1, quantidade: 2 });
  const c = compararComAtual(u, new Map([['m|4', 20]]));
  assert.deepEqual(c.novos.map((x) => x.vinculo_meta_id), ['n']);
  assert.deepEqual(c.diferentes.map((x) => [x.semana, x.atual]), [[1, undefined], [4, 20]]);
});

test('CNES nos dois lados: casa só pelo CNES, sem aviso', () => {
  const comCnes: AlvoMeta[] = [{ ...alvos[0], cnes: '2080130' }, { ...alvos[1], cnes: '2080148' }];
  const l = lerLinha({ Profissional: 'Ana Souza', Unidade: 'UBS Centro', CNES: '2080148', Atividade: 'Visita domiciliar', S1: 3 }, 0);
  const r = casarLinhas([l], comCnes);
  assert.deepEqual(r.updates, [{ vinculo_meta_id: 'm2', semana: 1, quantidade: 3 }]);
  assert.deepEqual(r.unidadesSemCnes, []);
});

test('unidade do sistema sem CNES: casa pelo nome e avisa', () => {
  const l = lerLinha({ Profissional: 'Ana Souza', Unidade: 'UBS Norte', CNES: '2080148', Atividade: 'Visita domiciliar', S1: 2 }, 0);
  const r = casarLinhas([l], alvos);
  assert.deepEqual(r.updates, [{ vinculo_meta_id: 'm2', semana: 1, quantidade: 2 }]);
  assert.deepEqual(r.unidadesSemCnes, ['UBS Norte']);
});
