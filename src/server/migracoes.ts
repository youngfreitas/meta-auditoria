import type Database from 'better-sqlite3';
import fs from 'fs';
import { calculateMonthlyTarget, semanasPadrao } from '../domain/redistribution';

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

const temColuna = (db: Db, tabela: string, coluna: string) =>
  (db.prepare(`PRAGMA table_info(${tabela})`).all() as { name: string }[]).some((c) => c.name === coluna);
const temTabela = (db: Db, tabela: string) =>
  !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(tabela);

const METAS_AVULSAS_DDL = `CREATE TABLE IF NOT EXISTS metas_avulsas (
  id TEXT PRIMARY KEY,
  contrato_id TEXT NOT NULL,
  lote_id TEXT NOT NULL,
  cargo_id TEXT NOT NULL,
  codigo TEXT,
  descricao TEXT NOT NULL,
  periodicidade TEXT NOT NULL CHECK(periodicidade IN ('semanal', 'mensal')),
  quantidade_referencia INTEGER,
  ativa INTEGER NOT NULL DEFAULT 1,
  criado_por TEXT,
  criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (contrato_id) REFERENCES contracts(id),
  FOREIGN KEY (cargo_id) REFERENCES cargos(id)
)`;

/**
 * 006: metas podem ser arquivadas (nunca apagadas, para preservar a produção) e podem vir de uma meta
 * avulsa ("fora do contrato"). `meta_modelo_item_id` passa a aceitar nulo; exatamente uma origem.
 * `team_id` fica só como histórico das metas de equipe arquivadas (sem FK).
 */
const m006Arquivamento: Migracao = {
  id: '006_arquivamento_metas',
  up: (db) => {
    db.exec(METAS_AVULSAS_DDL);
    if (temColuna(db, 'vinculo_metas', 'arquivada_em')) return;
    const teamCol = temColuna(db, 'vinculo_metas', 'team_id') ? 'team_id' : 'NULL';
    db.exec(`CREATE TABLE vinculo_metas_novo (
      id TEXT PRIMARY KEY,
      competencia_id TEXT NOT NULL,
      vinculo_id TEXT,
      meta_modelo_item_id TEXT,
      meta_avulsa_id TEXT,
      team_id TEXT,
      descricao_atividade TEXT NOT NULL,
      periodicidade TEXT NOT NULL,
      quantidade_referencia INTEGER,
      meta_mensal INTEGER NOT NULL,
      meta_mensal_ajustada_motivo TEXT,
      is_total_resumo INTEGER NOT NULL DEFAULT 0,
      ordem INTEGER NOT NULL DEFAULT 0,
      arquivada_em TEXT,
      arquivada_motivo TEXT,
      CHECK ((meta_modelo_item_id IS NULL) <> (meta_avulsa_id IS NULL)),
      FOREIGN KEY (competencia_id) REFERENCES competencias(id) ON DELETE CASCADE,
      FOREIGN KEY (vinculo_id) REFERENCES vinculos_mensais(id) ON DELETE CASCADE,
      FOREIGN KEY (meta_modelo_item_id) REFERENCES meta_modelo_itens(id),
      FOREIGN KEY (meta_avulsa_id) REFERENCES metas_avulsas(id)
    )`);
    db.exec(`INSERT INTO vinculo_metas_novo (id, competencia_id, vinculo_id, meta_modelo_item_id, team_id, descricao_atividade, periodicidade,
        quantidade_referencia, meta_mensal, meta_mensal_ajustada_motivo, is_total_resumo, ordem)
      SELECT id, competencia_id, vinculo_id, meta_modelo_item_id, ${teamCol}, descricao_atividade, periodicidade,
        quantidade_referencia, meta_mensal, meta_mensal_ajustada_motivo, is_total_resumo, ordem FROM vinculo_metas`);
    db.exec('DROP TABLE vinculo_metas; ALTER TABLE vinculo_metas_novo RENAME TO vinculo_metas;');
    db.exec('CREATE INDEX IF NOT EXISTS idx_metas_vinculo ON vinculo_metas(vinculo_id)');
  },
};

/** 007: ligação explícita cargo ↔ meta do plano (preenchida a partir de meta_modelo_itens.cargo_id). */
const m007CargoMetas: Migracao = {
  id: '007_cargo_metas',
  up: (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS cargo_metas (
      cargo_id TEXT NOT NULL,
      meta_modelo_item_id TEXT NOT NULL,
      PRIMARY KEY (cargo_id, meta_modelo_item_id),
      FOREIGN KEY (cargo_id) REFERENCES cargos(id) ON DELETE CASCADE,
      FOREIGN KEY (meta_modelo_item_id) REFERENCES meta_modelo_itens(id) ON DELETE CASCADE
    )`);
    db.exec(`INSERT OR IGNORE INTO cargo_metas (cargo_id, meta_modelo_item_id)
      SELECT cargo_id, id FROM meta_modelo_itens WHERE cargo_id IS NOT NULL AND natureza <> 'equipe'`);
  },
};

/**
 * 008: remove as equipes. Itens de plano de natureza "equipe" viram individuais e ligados aos cargos do serviço
 * (ou do tipo de equipe, quando o item não tem serviço); as metas de equipe existentes são arquivadas
 * (produção preservada) e, em competências não encerradas, ganham cópias individuais para os vínculos dos cargos ligados.
 */
const m008RemoverEquipes: Migracao = {
  id: '008_remover_equipes',
  up: (db) => {
    const legado = temTabela(db, 'teams');
    const itens = db.prepare("SELECT * FROM meta_modelo_itens WHERE natureza = 'equipe'").all() as any[];
    const ligar = db.prepare('INSERT OR IGNORE INTO cargo_metas (cargo_id, meta_modelo_item_id) VALUES (?, ?)');
    for (const it of itens) {
      const cargos = new Set<string>();
      if (it.servico) {
        for (const r of db.prepare(`SELECT DISTINCT cargo_id FROM meta_modelo_itens
          WHERE modelo_id = ? AND servico = ? AND cargo_id IS NOT NULL AND natureza <> 'equipe'`).all(it.modelo_id, it.servico) as any[]) cargos.add(r.cargo_id);
      }
      if (legado && it.tipo_equipe && temColuna(db, 'vinculos_mensais', 'team_id')) {
        for (const r of db.prepare(`SELECT DISTINCT v.cargo_id FROM vinculos_mensais v JOIN teams t ON t.id = v.team_id
          WHERE LOWER(t.tipo) = LOWER(?)`).all(it.tipo_equipe) as any[]) cargos.add(r.cargo_id);
      }
      if (it.cargo_id) cargos.add(it.cargo_id);
      cargos.forEach((c) => ligar.run(c, it.id));
    }
    db.exec("UPDATE meta_modelo_itens SET natureza = 'individual', tipo_equipe = NULL WHERE natureza = 'equipe'");

    if (temColuna(db, 'vinculo_metas', 'team_id')) {
      const doTime = db.prepare('SELECT * FROM vinculo_metas WHERE team_id IS NOT NULL AND arquivada_em IS NULL').all() as any[];
      const novoVm = db.prepare(`INSERT OR IGNORE INTO vinculo_metas (id, competencia_id, vinculo_id, meta_modelo_item_id, descricao_atividade,
        periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const m of doTime) {
        db.prepare("UPDATE vinculo_metas SET arquivada_em = CURRENT_TIMESTAMP, arquivada_motivo = 'equipe_removida' WHERE id = ?").run(m.id);
        const comp = db.prepare('SELECT estado FROM competencias WHERE id = ?').get(m.competencia_id) as any;
        if (!comp || comp.estado === 'encerrada') continue;
        const vinculos = db.prepare(`SELECT v.id FROM vinculos_mensais v JOIN cargo_metas cm ON cm.cargo_id = v.cargo_id
          WHERE v.competencia_id = ? AND cm.meta_modelo_item_id = ?`).all(m.competencia_id, m.meta_modelo_item_id) as any[];
        for (const v of vinculos) {
          novoVm.run(`vm-${v.id}-${m.meta_modelo_item_id}`, m.competencia_id, v.id, m.meta_modelo_item_id, m.descricao_atividade,
            m.periodicidade, m.quantidade_referencia, calculateMonthlyTarget(m.quantidade_referencia, m.periodicidade) ?? 0, m.is_total_resumo, m.ordem);
        }
      }
    }

    if (temColuna(db, 'vinculos_mensais', 'team_id')) {
      const cols = (db.prepare('PRAGMA table_info(vinculos_mensais)').all() as { name: string }[]).map((c) => c.name).filter((c) => c !== 'team_id');
      db.exec(`CREATE TABLE vinculos_mensais_novo (
        id TEXT PRIMARY KEY,
        competencia_id TEXT NOT NULL,
        professional_id TEXT NOT NULL,
        unit_id TEXT NOT NULL,
        cargo_id TEXT NOT NULL,
        carga_horaria INTEGER NOT NULL DEFAULT 40,
        data_entrada TEXT,
        data_saida TEXT,
        version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        ordem INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (competencia_id) REFERENCES competencias(id) ON DELETE CASCADE,
        FOREIGN KEY (professional_id) REFERENCES professionals(id),
        FOREIGN KEY (unit_id) REFERENCES units(id),
        FOREIGN KEY (cargo_id) REFERENCES cargos(id)
      )`);
      const lista = cols.join(', ');
      db.exec(`INSERT INTO vinculos_mensais_novo (${lista}) SELECT ${lista} FROM vinculos_mensais`);
      db.exec('DROP TABLE vinculos_mensais; ALTER TABLE vinculos_mensais_novo RENAME TO vinculos_mensais;');
      db.exec('CREATE INDEX IF NOT EXISTS idx_vinculos_competencia ON vinculos_mensais(competencia_id)');
    }
    db.exec('DROP TABLE IF EXISTS teams');
  },
};

/** 009: ordem do vínculo dentro de (competência, unidade, cargo), preenchida em ordem alfabética. */
const m009Ordem: Migracao = {
  id: '009_ordem_vinculo',
  up: (db) => {
    if (!temColuna(db, 'vinculos_mensais', 'ordem')) db.exec('ALTER TABLE vinculos_mensais ADD COLUMN ordem INTEGER NOT NULL DEFAULT 0');
    const grupos = db.prepare('SELECT DISTINCT competencia_id, unit_id, cargo_id FROM vinculos_mensais').all() as any[];
    const lista = db.prepare(`SELECT v.id FROM vinculos_mensais v JOIN professionals p ON p.id = v.professional_id
      WHERE v.competencia_id = ? AND v.unit_id = ? AND v.cargo_id = ? ORDER BY p.nome_completo COLLATE NOCASE, v.id`);
    const upd = db.prepare('UPDATE vinculos_mensais SET ordem = ? WHERE id = ?');
    for (const g of grupos) (lista.all(g.competencia_id, g.unit_id, g.cargo_id) as any[]).forEach((r, i) => upd.run(i + 1, r.id));
  },
};

/**
 * 010: equipes voltam como agrupamento organizacional da unidade (várias por unidade, ex.: "Cícero Gomes" e "Sumaré").
 * O profissional entra na equipe pelo vínculo mensal (`team_id`); as metas continuam individuais e não dependem da equipe.
 */
const m010Equipes: Migracao = {
  id: '010_equipes',
  up: (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL,
      nome TEXT NOT NULL,
      ine TEXT,
      tipo TEXT NOT NULL DEFAULT 'ESF',
      codigo_local TEXT,
      FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_teams_unit ON teams(unit_id)');
    if (!temColuna(db, 'vinculos_mensais', 'team_id')) {
      db.exec('ALTER TABLE vinculos_mensais ADD COLUMN team_id TEXT REFERENCES teams(id) ON DELETE SET NULL');
    }
    db.exec('CREATE INDEX IF NOT EXISTS idx_vinculos_team ON vinculos_mensais(team_id)');
  },
};

/** 011: registro das importações, para reconhecer um arquivo já importado. */
const m011Importacoes: Migracao = {
  id: '011_importacoes',
  up: (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS importacoes (
      id TEXT PRIMARY KEY,
      criada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      competencia_id TEXT NOT NULL,
      arquivo_nome TEXT NOT NULL,
      impressao TEXT NOT NULL,
      usuario_nome TEXT NOT NULL,
      valores INTEGER NOT NULL DEFAULT 0,
      populacoes INTEGER NOT NULL DEFAULT 0,
      metas TEXT NOT NULL DEFAULT '[]'
    )`);
    db.exec('CREATE INDEX IF NOT EXISTS idx_importacoes_impressao ON importacoes(impressao)');
  },
};

/** 012: dados de contato da conta (o login continua em users.email). */
const m012Contato: Migracao = {
  id: '012_contato_usuario',
  up: (db) => {
    for (const coluna of ['email_contato', 'telefone']) {
      if (!temColuna(db, 'users', coluna)) db.exec(`ALTER TABLE users ADD COLUMN ${coluna} TEXT`);
    }
  },
};

export const MIGRACOES: Migracao[] = [m012Contato, m011Importacoes, m004Perfis, m005Semanas, m006Arquivamento, m007CargoMetas, m008RemoverEquipes, m009Ordem, m010Equipes];

/** Cópia consistente do banco (VACUUM INTO) antes da primeira migração pendente. */
function backup(db: Db, dbPath: string): string | null {
  if (!dbPath || dbPath === ':memory:' || !fs.existsSync(dbPath)) return null;
  const destino = `${dbPath}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
  return destino;
}

/**
 * Aplica as migrações pendentes em ordem. Cada uma roda numa transação própria, com FKs
 * desligadas (necessário para reconstruir tabelas) e `foreign_key_check` (só falha se a migração criar violações novas);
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
        // Violações que já existiam no banco (dados órfãos antigos) não bloqueiam; só as criadas pela migração.
        const antes = db.prepare('PRAGMA foreign_key_check').all().length;
        m.up(db);
        const depois = db.prepare('PRAGMA foreign_key_check').all().length;
        if (depois > antes) throw new Error(`Migração ${m.id}: criou ${depois - antes} violação(ões) de chave estrangeira`);
        if (antes > 0) console.warn(`Aviso: o banco já tinha ${antes} registro(s) com chave estrangeira inválida antes da migração ${m.id}.`);
        db.prepare('INSERT INTO schema_migrations (id) VALUES (?)').run(m.id);
      })();
    } finally {
      db.pragma('foreign_keys = ON');
    }
    feitas.push(m.id);
  }
  return feitas;
}
