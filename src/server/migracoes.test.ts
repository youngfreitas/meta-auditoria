import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { executarMigracoes, type Migracao } from './migracoes';

function novoDb() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec('CREATE TABLE schema_migrations (id TEXT PRIMARY KEY, aplicada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');
  return db;
}

test('aplica em ordem, uma única vez', () => {
  const db = novoDb();
  const ms: Migracao[] = [
    { id: '002_b', up: (d) => d.exec('INSERT INTO t VALUES (2)') },
    { id: '001_a', up: (d) => d.exec('CREATE TABLE t (n INTEGER)') },
  ];
  assert.deepEqual(executarMigracoes(db, ms), ['001_a', '002_b']);
  assert.deepEqual(executarMigracoes(db, ms), []);
  assert.equal((db.prepare('SELECT COUNT(*) c FROM t').get() as any).c, 1);
});

test('falha desfaz a migração e não a registra', () => {
  const db = novoDb();
  const ms: Migracao[] = [{ id: '001_x', up: (d) => { d.exec('CREATE TABLE t (n)'); throw new Error('boom'); } }];
  assert.throws(() => executarMigracoes(db, ms), /boom/);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='t'").get(), undefined);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM schema_migrations').get()!['c' as never], 0);
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
});

test('rejeita migração que deixa FK quebrada', () => {
  const db = novoDb();
  db.exec('CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE f (p_id INTEGER REFERENCES p(id))');
  const ms: Migracao[] = [{ id: '001_fk', up: (d) => d.exec('INSERT INTO f VALUES (99)') }];
  assert.throws(() => executarMigracoes(db, ms), /chave estrangeira/);
});

import { MIGRACOES } from './migracoes';

test('migração 005 cria semanas padrão e preserva a produção sem o CHECK 1..4', () => {
  const db = novoDb();
  db.exec(`CREATE TABLE competencias (id TEXT PRIMARY KEY, ano INTEGER, mes INTEGER);
    CREATE TABLE vinculo_metas (id TEXT PRIMARY KEY);
    CREATE TABLE producoes_semanais (id TEXT PRIMARY KEY, competencia_id TEXT NOT NULL, vinculo_meta_id TEXT NOT NULL,
      semana INTEGER NOT NULL CHECK(semana IN (1, 2, 3, 4)), quantidade INTEGER, updated_at TEXT, updated_by TEXT,
      semana_fechada INTEGER NOT NULL DEFAULT 0, UNIQUE(vinculo_meta_id, semana),
      FOREIGN KEY (competencia_id) REFERENCES competencias(id), FOREIGN KEY (vinculo_meta_id) REFERENCES vinculo_metas(id));
    INSERT INTO competencias VALUES ('2024-02', 2024, 2); INSERT INTO vinculo_metas VALUES ('m1');
    INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade) VALUES ('p1','2024-02','m1',3,7);`);
  const m005 = MIGRACOES.filter((m) => m.id === '005_competencia_semanas');
  executarMigracoes(db, m005);
  const sem = db.prepare('SELECT numero, data_inicio, data_fim FROM competencia_semanas ORDER BY numero').all() as any[];
  assert.equal(sem.length, 4);
  assert.equal(sem[3].data_fim, '2024-02-29');
  assert.equal((db.prepare('SELECT quantidade FROM producoes_semanais WHERE id = ?').get('p1') as any).quantidade, 7);
  db.prepare("INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade) VALUES ('p2','2024-02','m1',5,1)").run();
});
