import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARGOS, CONTRATO_REAL, ITENS_ADITIVO, ITENS_ORIGINAL, MODELOS, type ItemSeed,
} from './contrato69_2025';
import { SERVICOS_PLANO } from '../../domain/planoTrabalho';

const todos: ItemSeed[] = [...ITENS_ORIGINAL, ...ITENS_ADITIVO];
const achar = (itens: ItemSeed[], f: (i: ItemSeed) => boolean) => itens.filter(f);
const um = (itens: ItemSeed[], f: (i: ItemSeed) => boolean) => {
  const r = achar(itens, f);
  assert.equal(r.length, 1, `esperava 1 item, achou ${r.length}`);
  return r[0];
};

test('todo item tem fonte (página), serviço e lote válidos; ids e códigos únicos', () => {
  const servicos = new Set(SERVICOS_PLANO.map((s) => s.codigo));
  for (const i of todos) {
    assert.ok(i.fonte_pagina && /^p\. /.test(i.fonte_pagina), `sem fonte: ${i.id}`);
    assert.ok(servicos.has(i.servico), `serviço desconhecido: ${i.servico}`);
    assert.equal(SERVICOS_PLANO.find((s) => s.codigo === i.servico)!.lote_id, i.lote_id, `lote/serviço divergem: ${i.id}`);
  }
  assert.equal(new Set(todos.map((i) => i.id)).size, todos.length);
  assert.equal(new Set(ITENS_ORIGINAL.map((i) => i.codigo)).size, ITENS_ORIGINAL.length);
  assert.equal(new Set(ITENS_ADITIVO.map((i) => i.codigo)).size, ITENS_ADITIVO.length);
});

test('nenhum CBO de ACS fora de 515105 e nenhum outro cargo usa 515105', () => {
  for (const [k, c] of Object.entries(CARGOS)) {
    if (k === 'ACS') assert.equal(c.cbo, '515105');
    else assert.notEqual(c.cbo, '515105', k);
  }
  assert.equal(new Set(Object.values(CARGOS).map((c) => c.id)).size, Object.keys(CARGOS).length);
});

test('valores-âncora do contrato original', () => {
  const med = (d: string) => um(ITENS_ORIGINAL, (i) => i.servico === 'APS' && i.cargo_key === 'MEDICO' && i.descricao === d);
  assert.equal(med('Consultas agendadas').quantidade_referencia, 76);
  assert.equal(med('Consulta demanda espontânea').quantidade_referencia, 32);
  assert.equal(um(ITENS_ORIGINAL, (i) => i.cargo_key === 'MEDICO' && i.is_total_resumo === 1).quantidade_referencia, 114);
  assert.equal(um(ITENS_ORIGINAL, (i) => i.servico === 'CAPS_AD' && i.cargo_key === 'PSIQUIATRA' && i.carga_horaria_ref === 40).quantidade_referencia, 200);
  assert.equal(um(ITENS_ORIGINAL, (i) => i.servico === 'CEM' && i.quantidade_referencia === 7721).descricao.startsWith('Consultas Especialidades'), true);
  assert.equal(um(ITENS_ORIGINAL, (i) => i.servico === 'CRA' && i.descricao.startsWith('Programa de Esterilização')).quantidade_referencia, 130);
  assert.equal(um(ITENS_ORIGINAL, (i) => i.servico === 'CRA' && i.unidade_medida === 'horas').quantidade_referencia, 20);
  const acs = um(ITENS_ORIGINAL, (i) => i.cargo_key === 'ACS' && i.descricao === 'Visita domiciliar');
  assert.equal(acs.quantidade_referencia, 40);
  assert.match(acs.observacao!, /02 visitas domiciliares realizadas para todas as crianças menores de 6 meses/);
});

test('valores-âncora do aditivo', () => {
  assert.equal(um(ITENS_ADITIVO, (i) => i.cargo_key === 'MEDICO' && i.descricao === 'Consultas agendadas').quantidade_referencia, 64);
  assert.equal(um(ITENS_ADITIVO, (i) => i.cargo_key === 'MEDICO' && i.descricao === 'Consulta demanda espontânea').quantidade_referencia, 16);
  assert.equal(um(ITENS_ADITIVO, (i) => i.servico === 'SAMU_CENTRO').quantidade_referencia, 587);
  const far = achar(ITENS_ADITIVO, (i) => i.servico === 'FARMACIA_24H' && !i.is_total_resumo).map((i) => i.quantidade_referencia).sort();
  assert.deepEqual(far, [3500, 8003]);
  assert.equal(um(ITENS_ADITIVO, (i) => i.servico === 'CEO' && i.is_total_resumo === 1).quantidade_referencia, 485);
  assert.equal(um(ITENS_ADITIVO, (i) => i.servico === 'UPA_MARANDUBA' && i.descricao === 'Grupo III').quantidade_referencia, 10238);
  assert.match(um(ITENS_ADITIVO, (i) => i.servico === 'UPA_MARANDUBA' && i.descricao === 'Grupo III').observacao!, /anual: 122\.860/);
  assert.equal(achar(ITENS_ADITIVO, (i) => i.servico === 'CEM' && i.cargo_key === 'ENFERMEIRO').map((i) => i.quantidade_referencia).join(), '420,150');
  assert.equal(um(ITENS_ADITIVO, (i) => i.servico === 'CEM' && i.descricao.startsWith('Produção Global')).quantidade_referencia, 7721);
  assert.equal(achar(ITENS_ADITIVO, (i) => i.cargo_key === 'ASB').length, 0, 'aditivo não tem quadro de ASB');
});

test('"X atendimentos + N grupos" vira dois itens', () => {
  const ad = achar(ITENS_ADITIVO, (i) => i.servico === 'CAPS_AD' && i.cargo_key === 'PSICOLOGO' && i.carga_horaria_ref === 40);
  assert.deepEqual(ad.map((i) => [i.unidade_medida, i.quantidade_referencia]), [['atendimentos', 90], ['grupos', 8]]);
});

test('totais numéricos preservados como impressos (is_total_resumo)', () => {
  const total = (itens: ItemSeed[], servico: string) => itens.filter((i) => i.servico === servico && i.is_total_resumo).map((i) => i.quantidade_referencia);
  assert.deepEqual(total(ITENS_ADITIVO, 'UNIR'), [690]);
  assert.deepEqual(total(ITENS_ADITIVO, 'CAPS_AD'), [724]);
  assert.deepEqual(total(ITENS_ADITIVO, 'NUCLEO_VIOLENCIA'), [392]);
  assert.deepEqual(total(ITENS_ADITIVO, 'CAPS_IJ'), [631]);
  assert.deepEqual(total(ITENS_ADITIVO, 'CAPS_I'), [679]);
  assert.deepEqual(total(ITENS_ADITIVO, 'FARMACIA_24H'), [11503]);
});

test('modelos: original e aditivo com qualitativas e indicadores C/M/B', () => {
  assert.equal(MODELOS.length, 2);
  const [orig, adit] = MODELOS;
  assert.equal(orig.aditivo_id, null);
  assert.ok(adit.aditivo_id);
  for (const m of MODELOS) {
    assert.ok(m.fonte_documento);
    const cod = m.indicadores.map((i) => i.codigo);
    for (const c of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'M1', 'M2', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6']) assert.ok(cod.includes(c), `${m.id} sem ${c}`);
    assert.ok(m.qualitativas.every((q) => q.pag && q.meta && q.v1 !== null));
  }
  const q = adit.qualitativas.find((x) => x.meta.startsWith('Realizar a revisão periódica das filas'));
  assert.equal(q?.v1, '≥90');
  assert.equal(adit.qualitativas.find((x) => x.meta.startsWith('Ampliar a capacidade assistencial do Programa Melhor em Casa'))?.v1, '60 pacientes');
  assert.ok(orig.qualitativas.filter((x) => x.lote === 'lote-1').every((x) => x.v2 === null), 'APS original só tem a coluna de 2025');
});

test('contrato real: dados certos e campos pendentes', () => {
  assert.equal(CONTRATO_REAL.cnpj, '72.747.967/0001-42');
  assert.equal(CONTRATO_REAL.cnes_entidade, '2702193');
  assert.deepEqual(CONTRATO_REAL.campos_pendentes, ['valor_global', 'valor_mensal', 'vigencia_inicio', 'vigencia_fim', 'gestor_responsavel']);
});
