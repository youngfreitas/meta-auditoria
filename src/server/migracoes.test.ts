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

test('violação de FK que já existia não bloqueia a migração', () => {
  const db = novoDb();
  db.exec('CREATE TABLE p (id INTEGER PRIMARY KEY); CREATE TABLE f (p_id INTEGER REFERENCES p(id))');
  db.pragma('foreign_keys = OFF'); db.exec('INSERT INTO f VALUES (7)'); db.pragma('foreign_keys = ON');
  const w = console.warn; console.warn = () => {};
  assert.deepEqual(executarMigracoes(db, [{ id: '001_ok', up: (d) => d.exec('CREATE TABLE z (n)') }]), ['001_ok']);
  console.warn = w;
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

test('migrações 006–009: equipe vira meta individual dos cargos do serviço, histórico arquivado com a produção', () => {
  const db = novoDb();
  db.exec(`
    CREATE TABLE contracts (id TEXT PRIMARY KEY);
    CREATE TABLE competencias (id TEXT PRIMARY KEY, ano INTEGER, mes INTEGER, estado TEXT);
    CREATE TABLE cargos (id TEXT PRIMARY KEY);
    CREATE TABLE professionals (id TEXT PRIMARY KEY, nome_completo TEXT);
    CREATE TABLE units (id TEXT PRIMARY KEY);
    CREATE TABLE teams (id TEXT PRIMARY KEY, unit_id TEXT, nome TEXT, tipo TEXT);
    CREATE TABLE meta_modelo_itens (id TEXT PRIMARY KEY, modelo_id TEXT, cargo_id TEXT, tipo_equipe TEXT, natureza TEXT,
      servico TEXT, codigo_atividade TEXT);
    CREATE TABLE vinculos_mensais (id TEXT PRIMARY KEY, competencia_id TEXT NOT NULL, professional_id TEXT NOT NULL, unit_id TEXT NOT NULL,
      team_id TEXT, cargo_id TEXT NOT NULL, carga_horaria INTEGER NOT NULL DEFAULT 40, data_entrada TEXT, data_saida TEXT,
      version INTEGER NOT NULL DEFAULT 1, updated_at TEXT,
      FOREIGN KEY (competencia_id) REFERENCES competencias(id), FOREIGN KEY (team_id) REFERENCES teams(id));
    CREATE TABLE vinculo_metas (id TEXT PRIMARY KEY, competencia_id TEXT NOT NULL, vinculo_id TEXT, team_id TEXT,
      meta_modelo_item_id TEXT NOT NULL, descricao_atividade TEXT NOT NULL, periodicidade TEXT NOT NULL, quantidade_referencia INTEGER,
      meta_mensal INTEGER NOT NULL, meta_mensal_ajustada_motivo TEXT, is_total_resumo INTEGER NOT NULL DEFAULT 0, ordem INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (vinculo_id) REFERENCES vinculos_mensais(id) ON DELETE CASCADE, FOREIGN KEY (team_id) REFERENCES teams(id));
    CREATE TABLE producoes_semanais (id TEXT PRIMARY KEY, competencia_id TEXT NOT NULL, vinculo_meta_id TEXT NOT NULL,
      semana INTEGER NOT NULL, quantidade INTEGER, updated_at TEXT, updated_by TEXT, semana_fechada INTEGER NOT NULL DEFAULT 0,
      UNIQUE(vinculo_meta_id, semana), FOREIGN KEY (vinculo_meta_id) REFERENCES vinculo_metas(id) ON DELETE CASCADE);
    INSERT INTO contracts VALUES ('c1');
    INSERT INTO competencias VALUES ('2026-03', 2026, 3, 'aberta'), ('2026-01', 2026, 1, 'encerrada');
    INSERT INTO cargos VALUES ('fisio'), ('nutri'), ('medico');
    INSERT INTO professionals VALUES ('p1', 'Ana'), ('p2', 'Bia'), ('p3', 'Caio');
    INSERT INTO units VALUES ('u1');
    INSERT INTO teams VALUES ('t1', 'u1', 'eMulti Norte', 'eMulti');
    INSERT INTO meta_modelo_itens VALUES ('i-fisio', 'm1', 'fisio', NULL, 'individual', 'EMULTI', 'F1'),
      ('i-nutri', 'm1', 'nutri', NULL, 'individual', 'EMULTI', 'N1'),
      ('i-med', 'm1', 'medico', NULL, 'individual', 'APS', 'M1'),
      ('i-reuniao', 'm1', NULL, 'eMulti', 'equipe', 'EMULTI', 'R1');
    INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, team_id, cargo_id) VALUES
      ('v1', '2026-03', 'p1', 'u1', 't1', 'fisio'), ('v2', '2026-03', 'p2', 'u1', 't1', 'nutri'),
      ('v3', '2026-03', 'p3', 'u1', NULL, 'medico'), ('v4', '2026-03', 'p1', 'u1', NULL, 'fisio');
    INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal)
      VALUES ('vm-team', '2026-03', NULL, 't1', 'i-reuniao', 'Reunião eMulti', 'mensal', 2, 2),
             ('vm-ind', '2026-03', 'v1', NULL, 'i-fisio', 'Atendimento', 'semanal', 10, 40);
    INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade) VALUES ('pp', '2026-03', 'vm-team', 1, 2);
  `);
  const ids = ['006_arquivamento_metas', '007_cargo_metas', '008_remover_equipes', '009_ordem_vinculo'];
  executarMigracoes(db, MIGRACOES.filter((m) => ids.includes(m.id)));

  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'teams'").get(), undefined);
  assert.ok(!(db.prepare('PRAGMA table_info(vinculos_mensais)').all() as any[]).some((c) => c.name === 'team_id'));
  // item de equipe virou individual e foi ligado aos cargos do serviço EMULTI (fisio e nutri), não ao médico (APS)
  assert.equal((db.prepare("SELECT natureza FROM meta_modelo_itens WHERE id = 'i-reuniao'").get() as any).natureza, 'individual');
  const lig = (db.prepare("SELECT cargo_id FROM cargo_metas WHERE meta_modelo_item_id = 'i-reuniao' ORDER BY cargo_id").all() as any[]).map((r) => r.cargo_id);
  assert.deepEqual(lig, ['fisio', 'nutri']);
  // meta de equipe arquivada, com a produção preservada
  const arq = db.prepare("SELECT arquivada_motivo FROM vinculo_metas WHERE id = 'vm-team'").get() as any;
  assert.equal(arq.arquivada_motivo, 'equipe_removida');
  assert.equal((db.prepare("SELECT quantidade FROM producoes_semanais WHERE id = 'pp'").get() as any).quantidade, 2);
  // cópias individuais nos vínculos dos cargos ligados (v1, v2, v4), sem produção
  const copias = (db.prepare("SELECT vinculo_id FROM vinculo_metas WHERE meta_modelo_item_id = 'i-reuniao' AND arquivada_em IS NULL ORDER BY vinculo_id").all() as any[]).map((r) => r.vinculo_id);
  assert.deepEqual(copias, ['v1', 'v2', 'v4']);
  // meta individual intacta; ordem alfabética por (competência, unidade, cargo)
  assert.equal((db.prepare("SELECT arquivada_em FROM vinculo_metas WHERE id = 'vm-ind'").get() as any).arquivada_em, null);
  assert.deepEqual((db.prepare("SELECT id, ordem FROM vinculos_mensais WHERE cargo_id = 'fisio' ORDER BY ordem").all() as any[]), [{ id: 'v1', ordem: 1 }, { id: 'v4', ordem: 2 }]);
  // exatamente uma origem por meta
  assert.throws(() => db.prepare("INSERT INTO vinculo_metas (id, competencia_id, descricao_atividade, periodicidade, meta_mensal) VALUES ('x','2026-03','d','mensal',1)").run());
});

test('migração 010: cria teams e vinculos_mensais.team_id (SET NULL ao apagar a equipe) sem tocar nos vínculos existentes', () => {
  const db = novoDb();
  db.exec(`
    CREATE TABLE units (id TEXT PRIMARY KEY);
    CREATE TABLE vinculos_mensais (id TEXT PRIMARY KEY, unit_id TEXT NOT NULL);
    INSERT INTO units VALUES ('u1'); INSERT INTO vinculos_mensais VALUES ('v1', 'u1');
  `);
  executarMigracoes(db, MIGRACOES.filter((m) => m.id === '010_equipes'));
  assert.ok((db.prepare('PRAGMA table_info(vinculos_mensais)').all() as any[]).some((c) => c.name === 'team_id'));
  assert.equal((db.prepare('SELECT team_id FROM vinculos_mensais WHERE id = ?').get('v1') as any).team_id, null);
  db.prepare("INSERT INTO teams (id, unit_id, nome) VALUES ('t1', 'u1', 'Sumaré')").run();
  db.prepare("UPDATE vinculos_mensais SET team_id = 't1'").run();
  db.prepare("DELETE FROM teams WHERE id = 't1'").run();
  assert.equal((db.prepare('SELECT team_id FROM vinculos_mensais WHERE id = ?').get('v1') as any).team_id, null);
  // idempotente
  executarMigracoes(db, MIGRACOES.filter((m) => m.id === '010_equipes'));
});
