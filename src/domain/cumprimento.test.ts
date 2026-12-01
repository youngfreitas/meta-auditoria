import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirCumprimento } from './cumprimento';

const atividade = (id: string, meta: number, prod: number, extra = {}) =>
  ({ id, descricao_atividade: id, meta_mensal: meta, producaoMensal: prod, quantidade_referencia: meta, is_total_resumo: 0, ...extra });
const unidade = (id: string, atividades: unknown[]) =>
  ({ id, nome: id, cargos: [{ cargo_nome: 'ACS', profissionais: [{ professional_id: `p-${id}`, nome_completo: id, atividades }] }] }) as any;

test('excedente não compensa a falta de outra meta', () => {
  const r = resumirCumprimento([unidade('A', [atividade('x', 10, 30), atividade('y', 10, 5)])], true);
  assert.equal(r.total.falta, 5);
  assert.equal(r.total.pct, 75);
  assert.equal(r.unidades[0].situacao, 'nao_cumpriu');
});

test('situação por período e atividades fora do cálculo', () => {
  const u = [unidade('B', [atividade('x', 10, 10), atividade('r', 10, 0, { is_total_resumo: 1 }), atividade('s', 0, 0)]), unidade('C', [atividade('y', 10, 0)])];
  const aberto = resumirCumprimento(u, false);
  assert.deepEqual(aberto.unidades.map((x) => [x.id, x.situacao]), [['C', 'em_andamento'], ['B', 'cumpriu']]);
  assert.equal(aberto.total.metas, 2);
});

test('filtro por profissional deixa só as unidades dele', () => {
  const r = resumirCumprimento([unidade('A', [atividade('x', 10, 1)]), unidade('B', [atividade('y', 10, 2)])], true, 'p-B');
  assert.deepEqual(r.unidades.map((x) => x.id), ['B']);
  assert.equal(r.total.produzido, 2);
});
