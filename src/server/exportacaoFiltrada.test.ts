import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import fs from 'fs';
import path from 'path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-exp-'));
process.chdir(tmp);
const { db, initDatabase } = await import('./db');
const { recortarSemanas, validarPedido } = await import('./exportacaoFiltrada');
const { linhasProducao } = await import('./exportacao');
initDatabase();

const base: any = {
  meta_id: 'm', competencia_id: 'c', competencia: 'C', unit_id: 'u', professional_id: 'p', periodos: [], unidade: 'U', cargo: 'C', profissional: 'P',
  populacao: '', carga_horaria: 40, atividade: 'A', total_resumo: false, periodicidade: 'Mensal', meta_ref: 10, meta_mensal: 100,
  metas: [25, 25, 25, 25], prod: [10, null, 30, 5], produzido: 45, falta: 55, pct: 45,
};

test('recorte de semanas: totais valem só para as semanas escolhidas', () => {
  const r = recortarSemanas(base, [1, 3]);
  assert.deepEqual(r.colunas.map((c) => c.numero), [1, 3]);
  assert.equal(r.produzido, 40);
  assert.equal(r.meta_mensal, 50);
  assert.equal(r.falta, 10);
  assert.equal(r.pct, 80);
});

test('todas as semanas mantêm a meta mensal', () => {
  const r = recortarSemanas(base, [1, 2, 3, 4]);
  assert.equal(r.meta_mensal, 100);
  assert.equal(r.produzido, 45);
});

test('validação do pedido', () => {
  db.prepare("INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id) VALUES ('2026-03','Março/2026',2026,3,'aberta','contrato-69-2025','pt-69-2025-original')").run();
  assert.match(validarPedido({ competencia_ids: [], semanas: [1], formato: 'pdf' }).erro!, /competência/);
  assert.match(validarPedido({ competencia_ids: ['2026-03'], semanas: [], formato: 'pdf' }).erro!, /semana/);
  assert.match(validarPedido({ competencia_ids: ['2026-03'], semanas: [1], formato: 'xml' }).erro!, /Formato/);
  const ok = validarPedido({ competencia_ids: ['2026-03'], semanas: [3, 1, 1], formato: 'csv', unidade_ids: ['u'], equipe_ids: ['e1'], lote_id: 'lote-1' });
  assert.deepEqual(ok.pedido!.semanas, [1, 3]);
  assert.deepEqual(ok.pedido!.equipe_ids, ['e1']);
  assert.equal(ok.pedido!.lote_id, 'lote-1');
});

test('filtros de unidade e profissional chegam ao SQL', () => {
  db.prepare("INSERT INTO units (id, nome, tipo_servico, lote_id, servico_plano) VALUES ('u1','UBS 1','Atenção Básica','lote-1','APS'), ('u2','UBS 2','Atenção Básica','lote-1','APS')").run();
  db.prepare("INSERT INTO professionals (id, nome_completo) VALUES ('p1','Ana'), ('p2','Bia')").run();
  for (const [v, p, u] of [['v1', 'p1', 'u1'], ['v2', 'p2', 'u2']]) {
    db.prepare("INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, cargo_id, carga_horaria) VALUES (?, '2026-03', ?, ?, 'cargo-acs', 40)").run(v, p, u);
    db.prepare("INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, meta_modelo_item_id, descricao_atividade, periodicidade, meta_mensal) SELECT 'vm-' || ?, '2026-03', ?, id, 'Visita', 'mensal', 10 FROM meta_modelo_itens LIMIT 1").run(v, v);
  }
  assert.equal(linhasProducao('2026-03').length, 2);
  assert.deepEqual(linhasProducao('2026-03', { unidade_ids: ['u1'] }).map((l) => l.profissional), ['Ana']);
  assert.deepEqual(linhasProducao('2026-03', { professional_ids: ['p2'] }).map((l) => l.unidade), ['UBS 2']);
});

test('a equipe recorta vínculos do mesmo profissional em outras unidades', () => {
  db.prepare("UPDATE units SET lote_id = 'lote-2' WHERE id = 'u2'").run();
  db.prepare("INSERT INTO teams (id, unit_id, nome) VALUES ('e1', 'u1', 'Equipe 1'), ('e2', 'u2', 'Equipe 2')").run();
  db.prepare("UPDATE vinculos_mensais SET team_id = 'e1' WHERE id = 'v1'").run();
  db.prepare("UPDATE vinculos_mensais SET professional_id = 'p1', team_id = 'e2' WHERE id = 'v2'").run();

  assert.deepEqual(linhasProducao('2026-03', { professional_ids: ['p1'] }).map((l) => l.unit_id), ['u1', 'u2']);
  assert.deepEqual(linhasProducao('2026-03', { professional_ids: ['p1'], equipe_ids: ['e1'] }).map((l) => l.unit_id), ['u1']);
  assert.deepEqual(linhasProducao('2026-03', { equipe_ids: ['e1'], unidade_ids: ['u2'] }), []);
  assert.deepEqual(linhasProducao('2026-03', { lote_id: 'lote-2' }).map((l) => l.unit_id), ['u2']);
});

test.after(() => { db.close(); process.chdir(os.tmpdir()); fs.rmSync(tmp, { recursive: true, force: true }); });
