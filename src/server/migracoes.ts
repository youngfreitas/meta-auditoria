import type Database from 'better-sqlite3';
import fs from 'fs';

type Db = Database.Database;

export interface Migracao {
  /** Identificador único e ordenável, gravado em `schema_migrations` (ex.: '004_perfis'). */
  id: string;
  /** Roda dentro de transação, com foreign_keys desligadas. */
  up: (db: Db) => void;
}

/** Lista numerada de migrações da reestruturação. Cada etapa do plano acrescenta a sua. */
export const MIGRACOES: Migracao[] = [];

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
