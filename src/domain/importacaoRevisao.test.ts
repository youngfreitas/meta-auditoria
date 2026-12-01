import test from 'node:test';
import assert from 'node:assert/strict';
import { modoSugerido, montarRevisao, updatesDaMeta } from './importacaoRevisao';

const periodos = [1, 2, 3, 4].map((numero) => ({ numero, data_inicio: `2026-11-${String(numero * 7 - 6).padStart(2, '0')}`, data_fim: `2026-11-${String(numero * 7).padStart(2, '0')}` }));
const metas = new Map([['m', { profissional: 'Ana', unidade: 'UBS', atividade: 'Visita', metaMensal: 40 }]]);
const rev = (arquivo: number[], atual: Record<number, number>, hoje = '2026-12-01') => montarRevisao(
  arquivo.map((quantidade, i) => ({ vinculo_meta_id: 'm', semana: i + 1, quantidade })),
  new Map(Object.entries(atual).map(([s, v]) => [`m|${s}`, v])), metas, { m: [2] }, periodos, hoje,
)[0];
const codigos = (m: ReturnType<typeof rev>) => m.apontamentos.map((a) => a.codigo);
const valores = (m: ReturnType<typeof rev>, modo: Parameters<typeof updatesDaMeta>[1]) => updatesDaMeta(m, modo).map((u) => [u.semana, u.quantidade]);

test('dado novo é sugerido para preencher; divergente e igual ficam como estão', () => {
  assert.equal(modoSugerido(rev([5], {})), 'completar');
  assert.equal(modoSugerido(rev([5], { 1: 3 })), 'manter');
  assert.equal(modoSugerido(rev([5], { 1: 5 })), 'manter');
});
test('cada modo calcula o resultado e só devolve o que muda', () => {
  const m = rev([5, 6, 7], { 1: 5, 2: 2 });
  assert.deepEqual(valores(m, 'manter'), []);
  assert.deepEqual(valores(m, 'completar'), [[3, 7]]);
  assert.deepEqual(valores(m, 'somar'), [[1, 10], [2, 8], [3, 7]]);
  assert.deepEqual(valores(m, 'substituir'), [[2, 6], [3, 7]]);
});
test('aponta redução, total em uma semana e repetição', () => {
  assert.ok(codigos(rev([2], { 1: 30 })).includes('reducao'));
  assert.ok(codigos(rev([10, 10], { 4: 20 })).includes('total_em_uma_semana'));
  assert.ok(codigos(rev([5], { 1: 5 })).includes('repetido'));
});
test('aponta período futuro e produção muito acima da meta', () => {
  assert.ok(codigos(rev([5], {}, '2026-10-31')).includes('futuro'));
  assert.ok(codigos(rev([90], {})).includes('muito_acima'));
  assert.deepEqual(codigos(rev([10], {})), []);
});
