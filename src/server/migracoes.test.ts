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
