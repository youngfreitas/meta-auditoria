import type Database from 'better-sqlite3';
import fs from 'fs';
import { semanasPadrao } from '../domain/redistribution';

type Db = Database.Database;

export interface Migracao {
  /** Identificador único e ordenável, gravado em `schema_migrations` (ex.: '004_perfis'). */
  id: string;
  /** Roda dentro de transação, com foreign_keys desligadas. */
  up: (db: Db) => void;
}

/** Lista numerada de migrações da reestruturação. Cada etapa do plano acrescenta a sua. */
/** Tabela de usuários (perfis da reestruturação). */
export const USERS_DDL = (name: string) => `
  CREATE TABLE ${name} (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE, -- login
    cargo TEXT NOT NULL DEFAULT 'Operador do Sistema',
    perfil TEXT NOT NULL DEFAULT 'acompanhamento' CHECK (perfil IN ('operador', 'auditor', 'acompanhamento')),
    senha_hash TEXT NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    trocar_senha INTEGER NOT NULL DEFAULT 0,
    tentativas_falhas INTEGER NOT NULL DEFAULT 0,
    bloqueado_ate TEXT,
    ultimo_login TEXT,
    criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    unidades_autorizadas TEXT -- JSON array of unit_ids
  )`;

/** 004: users.perfil dev→operador, padrao→acompanhamento; revoga sessões dos rebaixados. */
const m004Perfis: Migracao = {
  id: '004_perfis',
  up: (db) => {
    const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get() as { sql: string } | undefined;
    if (!row || !row.sql.includes("'dev'")) return; // banco novo já nasce no formato atual
    const rebaixados = (db.prepare("SELECT id FROM users WHERE perfil = 'padrao'").all() as { id: string }[]).map((r) => r.id);
    const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((c) => c.name);
    const lista = cols.join(', ');
    const sel = cols.map((c) => (c === 'perfil' ? "CASE perfil WHEN 'dev' THEN 'operador' ELSE 'acompanhamento' END" : c)).join(', ');
    db.exec(USERS_DDL('users_novo'));
    db.exec(`INSERT INTO users_novo (${lista}) SELECT ${sel} FROM users`);
    db.exec('DROP TABLE users; ALTER TABLE users_novo RENAME TO users;');
    for (const id of rebaixados) {
      db.prepare('UPDATE sessoes SET revogada_em = CURRENT_TIMESTAMP WHERE user_id = ? AND revogada_em IS NULL').run(id);
    }
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, user_nome, acao, entidade, entidade_id, valor_anterior, valor_novo, justificativa)
       VALUES (?, 'sistema', 'Sistema', 'MIGRACAO_PERFIS', 'USER', 'todos', ?, ?, ?)`
    ).run(`audit-${Date.now()}-mig004`, JSON.stringify({ perfis: ['dev', 'padrao'] }),
      JSON.stringify({ perfis: ['operador', 'acompanhamento'], sessoes_encerradas: rebaixados.length }),
      'dev→operador; padrao→acompanhamento (menor privilégio). Sessões dos rebaixados encerradas.');
  },
};

/** 005: semanas editáveis por competência; producoes_semanais deixa de limitar a semana a 1..4. */
const m005Semanas: Migracao = {
  id: '005_competencia_semanas',
  up: (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS competencia_semanas (
      id TEXT PRIMARY KEY,
      competencia_id TEXT NOT NULL,
      numero INTEGER NOT NULL,
      data_inicio TEXT NOT NULL,
      data_fim TEXT NOT NULL,
      UNIQUE (competencia_id, numero),
      FOREIGN KEY (competencia_id) REFERENCES competencias(id) ON DELETE CASCADE
    )`);
    const ins = db.prepare('INSERT OR IGNORE INTO competencia_semanas (id, competencia_id, numero, data_inicio, data_fim) VALUES (?, ?, ?, ?, ?)');
    for (const c of db.prepare('SELECT id, ano, mes FROM competencias').all() as { id: string; ano: number; mes: number }[]) {
      for (const w of semanasPadrao(c.ano, c.mes)) ins.run(`${c.id}-s${w.numero}`, c.id, w.numero, w.data_inicio, w.data_fim);
    }
    const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'producoes_semanais'").get() as { sql: string } | undefined;
    if (row && /CHECK\s*\(\s*semana\s+IN/i.test(row.sql)) {
      db.exec(`CREATE TABLE producoes_semanais_novo (
        id TEXT PRIMARY KEY,
        competencia_id TEXT NOT NULL,
        vinculo_meta_id TEXT NOT NULL,
        semana INTEGER NOT NULL CHECK (semana >= 1),
        quantidade INTEGER,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_by TEXT,
        semana_fechada INTEGER NOT NULL DEFAULT 0,
        UNIQUE (vinculo_meta_id, semana),
        FOREIGN KEY (competencia_id) REFERENCES competencias(id) ON DELETE CASCADE,
        FOREIGN KEY (vinculo_meta_id) REFERENCES vinculo_metas(id) ON DELETE CASCADE
      )`);
      db.exec(`INSERT INTO producoes_semanais_novo (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_at, updated_by, semana_fechada)
        SELECT id, competencia_id, vinculo_meta_id, semana, quantidade, updated_at, updated_by, semana_fechada FROM producoes_semanais`);
      db.exec('DROP TABLE producoes_semanais; ALTER TABLE producoes_semanais_novo RENAME TO producoes_semanais;');
      db.exec('CREATE INDEX IF NOT EXISTS idx_producoes_meta ON producoes_semanais(vinculo_meta_id)');
    }
  },
};

export const MIGRACOES: Migracao[] = [m004Perfis, m005Semanas];

/** Cópia consistente do banco (VACUUM INTO) antes da primeira migração pendente. */
function backup(db: Db, dbPath: string): string | null {
  if (!dbPath || dbPath === ':memory:' || !fs.existsSync(dbPath)) return null;
  const destino = `${dbPath}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  return destino;
}

/**
 * Aplica as migrações pendentes em ordem. Cada uma roda numa transação própria, com FKs
 * desligadas (necessário para reconstruir tabelas) e `foreign_key_check` ao final;
 * qualquer falha desfaz a migração e interrompe o processo.
 */
export function executarMigracoes(db: Db, migracoes: Migracao[] = MIGRACOES, dbPath = ''): string[] {
  const aplicadas = new Set((db.prepare('SELECT id FROM schema_migrations').all() as { id: string }[]).map((r) => r.id));
  const pendentes = migracoes.filter((m) => !aplicadas.has(m.id)).sort((a, b) => a.id.localeCompare(b.id));
  if (pendentes.length === 0) return [];

  backup(db, dbPath);
  const feitas: string[] = [];
  for (const m of pendentes) {
    db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        m.up(db);
        const quebras = db.prepare('PRAGMA foreign_key_check').all();
        if (quebras.length > 0) throw new Error(`Migração ${m.id}: ${quebras.length} violação(ões) de chave estrangeira`);
        db.prepare('INSERT INTO schema_migrations (id) VALUES (?)').run(m.id);
      })();
    } finally {
      db.pragma('foreign_keys = ON');
    }
    feitas.push(m.id);
  }
  return feitas;
}
