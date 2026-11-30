import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import fs from 'fs';
import path from 'path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-vinc-'));
process.chdir(tmp);
const { db, initDatabase } = await import('./db');
const v = await import('./vinculos');
initDatabase();

const CONTRATO = 'contrato-69-2025';
const MODELO = 'pt-69-2025-original';
db.prepare("INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id) VALUES ('2026-03','Março/2026',2026,3,'aberta',?,?)").run(CONTRATO, MODELO);
db.prepare("INSERT INTO units (id, nome, tipo_servico, lote_id, servico_plano) VALUES ('u1','UBS','Atenção Básica','lote-1','APS')").run();
db.prepare("INSERT INTO professionals (id, nome_completo) VALUES ('p1','Ana'), ('p2','Bia')").run();
const mk = (id: string, prof: string, cargo: string) => {
  db.prepare("INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, cargo_id, carga_horaria) VALUES (?, '2026-03', ?, 'u1', ?, 40)").run(id, prof, cargo);
  v.gerarMetasDoVinculo(id, '2026-03', cargo);
};
const ativas = (id: string) => (db.prepare('SELECT descricao_atividade d FROM vinculo_metas WHERE vinculo_id = ? AND arquivada_em IS NULL ORDER BY ordem').all(id) as any[]).map((r) => r.d);

test('metas do vínculo vêm de cargo_metas (cargo ACS do plano real)', () => {
  mk('v1', 'p1', 'cargo-acs');
  assert.ok(ativas('v1').length > 0);
});

test('desligar uma meta do cargo arquiva (produção preservada); religar reativa', () => {
  const primeira = db.prepare("SELECT id, meta_modelo_item_id item FROM vinculo_metas WHERE vinculo_id = 'v1' AND arquivada_em IS NULL LIMIT 1").get() as any;
  db.prepare("INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade) VALUES ('pr','2026-03',?,1,9)").run(primeira.id);
  const antes = ativas('v1').length;
  db.prepare('DELETE FROM cargo_metas WHERE cargo_id = ? AND meta_modelo_item_id = ?').run('cargo-acs', primeira.item);
  const d = v.gerarMetasDoVinculo('v1', '2026-03', 'cargo-acs', 'meta_desvinculada');
  assert.equal(d.perdidas.length, 1);
  assert.equal(ativas('v1').length, antes - 1);
  const arq = db.prepare('SELECT arquivada_motivo m FROM vinculo_metas WHERE id = ?').get(primeira.id) as any;
  assert.equal(arq.m, 'meta_desvinculada');
  assert.equal((db.prepare("SELECT quantidade q FROM producoes_semanais WHERE id = 'pr'").get() as any).q, 9);
  db.prepare('INSERT INTO cargo_metas (cargo_id, meta_modelo_item_id) VALUES (?, ?)').run('cargo-acs', primeira.item);
  v.gerarMetasDoVinculo('v1', '2026-03', 'cargo-acs');
  assert.equal(ativas('v1').length, antes);
  assert.equal((db.prepare('SELECT arquivada_em a FROM vinculo_metas WHERE id = ?').get(primeira.id) as any).a, null);
});

test('meta fora do contrato (avulsa) entra para o cargo no lote e sai ao desativar', () => {
  db.prepare("INSERT INTO metas_avulsas (id, contrato_id, lote_id, cargo_id, descricao, periodicidade, quantidade_referencia) VALUES ('av1', ?, 'lote-1', 'cargo-acs', 'Ação extra', 'mensal', 3)").run(CONTRATO);
  const d = v.gerarMetasDoVinculo('v1', '2026-03', 'cargo-acs');
  assert.equal(d.ganhas.length, 1);
  const m = db.prepare("SELECT meta_mensal mm, meta_avulsa_id a, meta_modelo_item_id i FROM vinculo_metas WHERE vinculo_id = 'v1' AND descricao_atividade = 'Ação extra'").get() as any;
  assert.deepEqual([m.mm, m.a, m.i], [3, 'av1', null]);
  db.prepare("UPDATE metas_avulsas SET ativa = 0 WHERE id = 'av1'").run();
  v.gerarMetasDoVinculo('v1', '2026-03', 'cargo-acs', 'meta_desvinculada');
  assert.ok(!ativas('v1').includes('Ação extra'));
});

test('troca de cargo arquiva as metas antigas e gera as do novo cargo sem apagar produção', () => {
  const total = (db.prepare("SELECT COUNT(*) c FROM vinculo_metas WHERE vinculo_id = 'v1'").get() as any).c;
  const outro = db.prepare("SELECT cargo_id c FROM cargo_metas WHERE cargo_id <> 'cargo-acs' GROUP BY cargo_id LIMIT 1").get() as any;
  db.prepare('UPDATE vinculos_mensais SET cargo_id = ? WHERE id = ?').run(outro.c, 'v1');
  v.gerarMetasDoVinculo('v1', '2026-03', outro.c, 'troca_cargo');
  assert.ok(ativas('v1').length > 0);
  assert.ok((db.prepare("SELECT COUNT(*) c FROM vinculo_metas WHERE vinculo_id = 'v1' AND arquivada_motivo = 'troca_cargo'").get() as any).c >= 1);
  assert.ok((db.prepare("SELECT COUNT(*) c FROM vinculo_metas WHERE vinculo_id = 'v1'").get() as any).c >= total);
  assert.equal((db.prepare("SELECT quantidade q FROM producoes_semanais WHERE id = 'pr'").get() as any).q, 9);
});

test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(tmp, { recursive: true, force: true }); });
