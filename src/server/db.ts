import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { aplicarContratoReal } from './seeds/aplicarContratoReal';

// Ensure data folder exists
const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'producao_saude.db');
export const db = new Database(DB_PATH);

// Enable WAL mode and foreign keys for high reliability and concurrency
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS contracts (
      id TEXT PRIMARY KEY,
      numero_processo TEXT NOT NULL,
      titulo TEXT NOT NULL,
      vigencia_inicio TEXT NOT NULL,
      vigencia_fim TEXT NOT NULL,
      documento_referencia TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS contract_lots (
      id TEXT PRIMARY KEY,
      contract_id TEXT NOT NULL,
      numero TEXT NOT NULL,
      area TEXT NOT NULL,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS contract_termo_referencia (
      id TEXT PRIMARY KEY,
      contract_id TEXT NOT NULL UNIQUE,
      numero_tr TEXT NOT NULL,
      data_aprovacao TEXT,
      responsavel_elaboracao TEXT,
      objeto_detalhado TEXT,
      justificativa_interesse_publico TEXT,
      diretrizes_atendimento TEXT,
      criterios_avaliacao TEXT,
      matriz_riscos TEXT,
      link_documento TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS contract_aditivos (
      id TEXT PRIMARY KEY,
      contract_id TEXT NOT NULL,
      numero TEXT NOT NULL,
      tipo TEXT NOT NULL,
      data_assinatura TEXT NOT NULL,
      vigencia_inicio TEXT,
      vigencia_fim TEXT,
      valor_acrescimo REAL DEFAULT 0,
      valor_supressao REAL DEFAULT 0,
      novo_valor_global REAL,
      novo_valor_mensal REAL,
      parecer_juridico TEXT,
      publicacao_diario TEXT,
      objeto_justificativa TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS contract_apostilamentos (
      id TEXT PRIMARY KEY,
      contract_id TEXT NOT NULL,
      numero TEXT NOT NULL,
      tipo TEXT NOT NULL,
      data_emissao TEXT NOT NULL,
      indice_reajuste TEXT,
      percentual_reajuste REAL,
      impacto_financeiro_mensal REAL DEFAULT 0,
      dotacao_orcamentaria TEXT,
      descricao TEXT NOT NULL,
      responsavel_registro TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS competencias (
      id TEXT PRIMARY KEY, -- e.g. "2026-01"
      nome TEXT NOT NULL,  -- e.g. "Janeiro/2026"
      ano INTEGER NOT NULL,
      mes INTEGER NOT NULL,
      estado TEXT NOT NULL CHECK(estado IN ('em_preparacao', 'aberta', 'encerrada')),
      contrato_id TEXT NOT NULL,
      meta_versao_id TEXT NOT NULL,
      encerrada_em TEXT,
      encerrada_por TEXT,
      FOREIGN KEY (contrato_id) REFERENCES contracts(id)
    );

    CREATE TABLE IF NOT EXISTS units (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      cnes TEXT, -- 7 digits preserved with zeros, optional
      tipo_servico TEXT NOT NULL,
      situacao TEXT NOT NULL DEFAULT 'ativo' CHECK(situacao IN ('ativo', 'inativo')),
      lote_id TEXT NOT NULL,
      FOREIGN KEY (lote_id) REFERENCES contract_lots(id)
    );

    CREATE TABLE IF NOT EXISTS teams (
      id TEXT PRIMARY KEY,
      unit_id TEXT NOT NULL,
      nome TEXT NOT NULL,
      codigo_local TEXT,
      ine TEXT, -- 10 digits preserved with zeros, optional
      tipo TEXT NOT NULL, -- ESF, ESB, eMulti, EMAD, Outro
      FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cargos (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      cbo TEXT,
      is_acs INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS professionals (
      id TEXT PRIMARY KEY,
      nome_completo TEXT NOT NULL,
      situacao TEXT NOT NULL DEFAULT 'ativo' CHECK(situacao IN ('ativo', 'inativo'))
    );

    CREATE TABLE IF NOT EXISTS vinculos_mensais (
      id TEXT PRIMARY KEY,
      competencia_id TEXT NOT NULL,
      professional_id TEXT NOT NULL,
      unit_id TEXT NOT NULL,
      team_id TEXT,
      cargo_id TEXT NOT NULL,
      carga_horaria INTEGER NOT NULL DEFAULT 40,
      data_entrada TEXT,
      data_saida TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (competencia_id) REFERENCES competencias(id) ON DELETE CASCADE,
      FOREIGN KEY (professional_id) REFERENCES professionals(id),
      FOREIGN KEY (unit_id) REFERENCES units(id),
      FOREIGN KEY (team_id) REFERENCES teams(id),
      FOREIGN KEY (cargo_id) REFERENCES cargos(id)
    );

    CREATE TABLE IF NOT EXISTS acs_populacao (
      id TEXT PRIMARY KEY,
      vinculo_id TEXT NOT NULL UNIQUE,
      competencia_id TEXT NOT NULL,
      populacao INTEGER, -- NULL means not informed, 0 is 0
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_by TEXT,
      FOREIGN KEY (vinculo_id) REFERENCES vinculos_mensais(id) ON DELETE CASCADE,
      FOREIGN KEY (competencia_id) REFERENCES competencias(id)
    );

    CREATE TABLE IF NOT EXISTS profissional_enquadramentos (
      id TEXT PRIMARY KEY,
      professional_id TEXT NOT NULL,
      contract_id TEXT NOT NULL,
      termo_referencia_id TEXT,
      aditivo_id TEXT,
      apostilamento_id TEXT,
      plano_trabalho_ref TEXT,
      data_inicio TEXT,
      data_fim TEXT,
      observacao TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (professional_id) REFERENCES professionals(id) ON DELETE CASCADE,
      FOREIGN KEY (contract_id) REFERENCES contracts(id) ON DELETE CASCADE,
      FOREIGN KEY (termo_referencia_id) REFERENCES contract_termo_referencia(id) ON DELETE SET NULL,
      FOREIGN KEY (aditivo_id) REFERENCES contract_aditivos(id) ON DELETE SET NULL,
      FOREIGN KEY (apostilamento_id) REFERENCES contract_apostilamentos(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS meta_modelos (
      id TEXT PRIMARY KEY,
      versao TEXT NOT NULL,
      descricao TEXT NOT NULL,
      vigencia_inicio TEXT NOT NULL,
      vigencia_fim TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta_modelo_itens (
      id TEXT PRIMARY KEY,
      modelo_id TEXT NOT NULL,
      cargo_id TEXT, -- NULL if team goal
      tipo_equipe TEXT, -- e.g. eMulti, ESF, if team goal
      codigo_atividade TEXT NOT NULL,
      descricao_atividade TEXT NOT NULL,
      natureza TEXT NOT NULL CHECK(natureza IN ('individual', 'equipe')),
      periodicidade TEXT NOT NULL CHECK(periodicidade IN ('semanal', 'mensal')),
      quantidade_referencia INTEGER, -- NULL if sem quota automatica
      is_total_resumo INTEGER NOT NULL DEFAULT 0,
      ordem INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (modelo_id) REFERENCES meta_modelos(id) ON DELETE CASCADE,
      FOREIGN KEY (cargo_id) REFERENCES cargos(id)
    );

    CREATE TABLE IF NOT EXISTS vinculo_metas (
      id TEXT PRIMARY KEY,
      competencia_id TEXT NOT NULL,
      vinculo_id TEXT, -- NULL if team goal
      team_id TEXT,    -- NULL if individual goal, populated for team goals
      meta_modelo_item_id TEXT NOT NULL,
      descricao_atividade TEXT NOT NULL,
      periodicidade TEXT NOT NULL,
      quantidade_referencia INTEGER,
      meta_mensal INTEGER NOT NULL,
      meta_mensal_ajustada_motivo TEXT,
      is_total_resumo INTEGER NOT NULL DEFAULT 0,
      ordem INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (competencia_id) REFERENCES competencias(id) ON DELETE CASCADE,
      FOREIGN KEY (vinculo_id) REFERENCES vinculos_mensais(id) ON DELETE CASCADE,
      FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
      FOREIGN KEY (meta_modelo_item_id) REFERENCES meta_modelo_itens(id)
    );

    CREATE TABLE IF NOT EXISTS producoes_semanais (
      id TEXT PRIMARY KEY,
      competencia_id TEXT NOT NULL,
      vinculo_meta_id TEXT NOT NULL,
      semana INTEGER NOT NULL CHECK(semana IN (1, 2, 3, 4)),
      quantidade INTEGER, -- NULL = not informed, 0 = confirmed 0
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_by TEXT,
      semana_fechada INTEGER NOT NULL DEFAULT 0,
      UNIQUE(vinculo_meta_id, semana),
      FOREIGN KEY (competencia_id) REFERENCES competencias(id) ON DELETE CASCADE,
      FOREIGN KEY (vinculo_meta_id) REFERENCES vinculo_metas(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      user_id TEXT NOT NULL,
      user_nome TEXT NOT NULL,
      acao TEXT NOT NULL,
      entidade TEXT NOT NULL,
      entidade_id TEXT NOT NULL,
      valor_anterior TEXT,
      valor_novo TEXT,
      justificativa TEXT
    );

    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      aplicada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS plano_metas_qualitativas (
      id TEXT PRIMARY KEY,
      modelo_id TEXT NOT NULL,
      lote_id TEXT,
      grupo TEXT,
      meta TEXT NOT NULL,
      indicador TEXT,
      ano_1 TEXT,
      valor_ano_1 TEXT, -- texto, preserva "≥90%", "60 pacientes", "≥90"
      ano_2 TEXT,
      valor_ano_2 TEXT,
      fonte_pagina TEXT,
      ordem INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (modelo_id) REFERENCES meta_modelos(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS plano_indicadores (
      id TEXT PRIMARY KEY,
      modelo_id TEXT NOT NULL,
      codigo TEXT NOT NULL, -- C1..C7, M1..M2, B1..B6 (e ACS = 8.4)
      titulo TEXT NOT NULL,
      descricao TEXT,
      criterios TEXT, -- JSON array de textos; só descritivos (sem metas percentuais)
      fonte_pagina TEXT,
      FOREIGN KEY (modelo_id) REFERENCES meta_modelos(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_vinculos_competencia ON vinculos_mensais(competencia_id);
    CREATE INDEX IF NOT EXISTS idx_producoes_meta ON producoes_semanais(vinculo_meta_id);
    CREATE INDEX IF NOT EXISTS idx_vinculos_competencia ON vinculos_mensais(competencia_id);
    CREATE INDEX IF NOT EXISTS idx_producoes_meta ON producoes_semanais(vinculo_meta_id);
    CREATE INDEX IF NOT EXISTS idx_metas_vinculo ON vinculo_metas(vinculo_id);
    CREATE INDEX IF NOT EXISTS idx_metas_team ON vinculo_metas(team_id);
    CREATE INDEX IF NOT EXISTS idx_audit_entidade ON audit_logs(entidade, entidade_id);
  `);

  // Autenticação: usuários (dev | padrao), sessões no servidor e trilha de auditoria ampliada.
  migrateUsers();
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessoes (
      id TEXT PRIMARY KEY, -- sha256 do token (o token em si nunca é gravado)
      user_id TEXT NOT NULL,
      criada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expira_em TEXT NOT NULL,
      ultimo_acesso TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      ip TEXT,
      user_agent TEXT,
      revogada_em TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_sessoes_user ON sessoes(user_id);
  `);
  try { db.exec(`ALTER TABLE audit_logs ADD COLUMN ip TEXT`); } catch {}
  try { db.exec(`ALTER TABLE audit_logs ADD COLUMN user_perfil TEXT`); } catch {}
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
  `);

  // Schema enhancements for Contratos & Convênios
  try { db.exec(`ALTER TABLE contracts ADD COLUMN tipo TEXT DEFAULT 'contrato_gestao'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN entidade TEXT DEFAULT 'Santa Casa de Misericórdia Irmandade Senhor dos Passos de Ubatuba'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN cnpj TEXT DEFAULT '72.747.967/0001-42'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN gestor_responsavel TEXT DEFAULT 'Secretaria Municipal de Saúde de Ubatuba'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN status_vigencia TEXT DEFAULT 'vigente'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN valor_global REAL DEFAULT 71309394.43`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN valor_mensal REAL`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN plano_trabalho TEXT DEFAULT 'Contrato de Gestão nº 69/2025 (Dispensa nº 142/2025): gestão, operacionalização e execução dos serviços da rede de saúde de Ubatuba em 4 lotes (APS, Atenção Especializada, Urgência e Emergência, Proteção e Bem-Estar Animal).'`); } catch {}
  try { db.exec(`ALTER TABLE meta_modelos ADD COLUMN contrato_id TEXT DEFAULT 'contrato-69-2025'`); } catch {}
  try { db.exec(`ALTER TABLE meta_modelo_itens ADD COLUMN contrato_id TEXT DEFAULT 'contrato-69-2025'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN cnes_entidade TEXT`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN campos_pendentes TEXT`); } catch {} // JSON: campos a confirmar
  try { db.exec(`ALTER TABLE meta_modelos ADD COLUMN aditivo_id TEXT`); } catch {} // NULL = plano original
  try { db.exec(`ALTER TABLE meta_modelos ADD COLUMN fonte_documento TEXT`); } catch {}
  try { db.exec(`ALTER TABLE units ADD COLUMN servico_plano TEXT`); } catch {} // serviço do plano de trabalho
  migrateMetaModeloItens();


  // Metas do sistema pertencem estritamente aos Contratos & Convênios, Termos Aditivos e Apostilamentos.
  // Conforme diretriz institucional: NUNCA inventar metas arbitrárias para cargos sem respaldo contratual.

  try {
    // If Fevereiro/2026 has 0 vínculos, copy vínculos and metas from Janeiro/2026
    const fevVinculos = db.prepare("SELECT COUNT(*) as c FROM vinculos_mensais WHERE competencia_id = '2026-02'").get() as { c: number };
    if (fevVinculos.c === 0) {
      const janVinculos = db.prepare("SELECT * FROM vinculos_mensais WHERE competencia_id = '2026-01'").all() as any[];
      for (const jv of janVinculos) {
        const newVinculoId = `vinc-${jv.professional_id}-2026-02-${jv.id.split('-').slice(-2, -1)[0] || '1'}`;
        db.prepare(`
          INSERT OR IGNORE INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, team_id, cargo_id, carga_horaria)
          VALUES (?, '2026-02', ?, ?, ?, ?, ?)
        `).run(newVinculoId, jv.professional_id, jv.unit_id, jv.team_id, jv.cargo_id, jv.carga_horaria);

        // Copy population if ACS
        const acsPop = db.prepare("SELECT populacao FROM acs_populacao WHERE vinculo_id = ?").get(jv.id) as any;
        if (acsPop !== undefined) {
          db.prepare(`
            INSERT OR IGNORE INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by)
            VALUES (?, ?, '2026-02', ?, 'Copiado de Janeiro/2026')
          `).run(`pop-${newVinculoId}`, newVinculoId, acsPop?.populacao ?? null);
        }

        // Copy Metas
        const janMetas = db.prepare("SELECT * FROM vinculo_metas WHERE vinculo_id = ?").all(jv.id) as any[];
        for (const jm of janMetas) {
          const newVmId = `vm-${newVinculoId}-${jm.meta_modelo_item_id}`;
          db.prepare(`
            INSERT OR IGNORE INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
            VALUES (?, '2026-02', ?, NULL, ?, ?, ?, ?, ?, ?, ?)
          `).run(newVmId, newVinculoId, jm.meta_modelo_item_id, jm.descricao_atividade, jm.periodicidade, jm.quantidade_referencia, jm.meta_mensal, jm.is_total_resumo, jm.ordem);
        }
      }
    }
  } catch (err) {
    console.error('Erro na sincronização pós-migração:', err);
  }

  // População vinculada só existe para ACS (CBO 515105): is_acs sempre deriva do CBO.
  try {
    db.exec(`UPDATE cargos SET is_acs = CASE WHEN TRIM(COALESCE(cbo, '')) = '515105' THEN 1 ELSE 0 END`);
    db.exec(`DELETE FROM acs_populacao WHERE vinculo_id IN (
      SELECT v.id FROM vinculos_mensais v JOIN cargos c ON c.id = v.cargo_id WHERE c.is_acs = 0
    )`);
  } catch (err) {
    console.error('Erro ao normalizar cargos ACS:', err);
  }

  // Carga real do Contrato 69/2025 (idempotente). Em banco antigo, remove a demonstração pelos ids conhecidos.
  aplicarContratoReal(db);
  popularDadosContrato69();
}

const META_ITENS_DDL = (name: string, ifNotExists = false) => `
  CREATE TABLE ${ifNotExists ? 'IF NOT EXISTS ' : ''}${name} (
    id TEXT PRIMARY KEY,
    modelo_id TEXT NOT NULL,
    cargo_id TEXT, -- NULL se meta de equipe ou de serviço
    tipo_equipe TEXT, -- ex.: eMulti, ESF, se meta de equipe
    codigo_atividade TEXT NOT NULL,
    descricao_atividade TEXT NOT NULL,
    natureza TEXT NOT NULL CHECK(natureza IN ('individual', 'equipe', 'servico')),
    periodicidade TEXT NOT NULL CHECK(periodicidade IN ('semanal', 'mensal')),
    quantidade_referencia INTEGER, -- NULL se sem cota automática
    is_total_resumo INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0,
    contrato_id TEXT DEFAULT 'contrato-69-2025',
    lote_id TEXT,
    servico TEXT, -- código do serviço do plano (APS, EMULTI, CEO, CAPS_AD...); NULL = qualquer serviço
    carga_horaria_ref INTEGER, -- NULL = qualquer carga horária
    unidade_medida TEXT,
    observacao TEXT,
    fonte_pagina TEXT,
    FOREIGN KEY (modelo_id) REFERENCES meta_modelos(id) ON DELETE CASCADE,
    FOREIGN KEY (cargo_id) REFERENCES cargos(id)
  )`;

/** Recria meta_modelo_itens de bancos antigos (CHECK sem 'servico' e sem as colunas novas). */
function migrateMetaModeloItens() {
  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'meta_modelo_itens'").get() as { sql: string } | undefined;
  if (!row || row.sql.includes("'servico'")) return;
  const cols = (db.prepare('PRAGMA table_info(meta_modelo_itens)').all() as any[]).map((c) => c.name);
  const comuns = ['id', 'modelo_id', 'cargo_id', 'tipo_equipe', 'codigo_atividade', 'descricao_atividade', 'natureza',
    'periodicidade', 'quantidade_referencia', 'is_total_resumo', 'ordem', 'contrato_id'].filter((c) => cols.includes(c));
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec(META_ITENS_DDL('meta_modelo_itens_novo'));
      db.exec(`INSERT INTO meta_modelo_itens_novo (${comuns.join(', ')}) SELECT ${comuns.join(', ')} FROM meta_modelo_itens`);
      db.exec('DROP TABLE meta_modelo_itens; ALTER TABLE meta_modelo_itens_novo RENAME TO meta_modelo_itens;');
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

function popularDadosContrato69() {
  // Dados do contrato conforme Processo 10.429/2025 (Contrato de Gestão 69/2025, Dispensa 142/2025).
  // Remove registros fictícios carregados em versões anteriores e grava os dados reais do processo.
  try {
    db.prepare(`UPDATE contracts SET
        numero_processo = '10429/2025',
        titulo = 'Contrato de Gestão nº 69/2025 - Dispensa nº 142/2025',
        vigencia_inicio = '2025-07-10',
        vigencia_fim = '2026-07-09',
        documento_referencia = 'Processo 10.429/2025 - Contrato de Gestão 69/2025 e Anexo I (Termo de Referência - Plano Operativo Anual)',
        tipo = 'contrato_gestao',
        entidade = 'Santa Casa de Misericórdia Irmandade Senhor dos Passos de Ubatuba',
        cnpj = '72.747.967/0001-42',
        gestor_responsavel = 'Secretaria Municipal de Saúde de Ubatuba',
        valor_global = 71309394.43,
        valor_mensal = NULL
      WHERE id = 'contrato-69-2025' AND (cnpj IS NULL OR cnpj <> '72.747.967/0001-42')`).run();
    db.prepare(`DELETE FROM contract_termo_referencia WHERE id = 'tr-contrato-69-2025' AND numero_tr = 'TR nº 14/2024 - SMS Ubatuba'`).run();
    db.prepare(`DELETE FROM contract_aditivos WHERE id = 'ta-01-contrato-69-2025'`).run();
    db.prepare(`DELETE FROM contract_apostilamentos WHERE id = 'ap-01-contrato-69-2025'`).run();

    const trExists = db.prepare('SELECT id FROM contract_termo_referencia WHERE contract_id = ?').get('contrato-69-2025');
    if (!trExists) {
      db.prepare(`
        INSERT INTO contract_termo_referencia (id, contract_id, numero_tr, objeto_detalhado)
        VALUES (?, ?, ?, ?)
      `).run(
        'tr-contrato-69-2025',
        'contrato-69-2025',
        'Anexo I - Termo de Referência / Plano Operativo Anual',
        'Fomento e execução de atividades de atuação em regime de gerenciamento complementar com o Poder Público Municipal, objetivando a gestão, operacionalização e execução dos serviços da rede de saúde, pelo período de 12 (doze) meses (Cláusula 1ª do Contrato de Gestão 69/2025).'
      );
    }

    // Apostilamentos (troca de dotação, art. 136 da Lei 14.133/2021, Cláusula 7ª do contrato)
    const apostilamentos = [
      { id: 'ap-01-contrato-69-2025', numero: 'Termo de Apostilamento nº 1', data: '2025-09-04', valor: 2000000.00 },
      { id: 'ap-02-contrato-69-2025', numero: 'Termo de Apostilamento nº 2', data: '2025-09-18', valor: 3000000.00 },
      { id: 'ap-03-contrato-69-2025', numero: 'Termo de Apostilamento nº 3', data: '2025-10-07', valor: 2676145.61 },
    ];
    for (const ap of apostilamentos) {
      db.prepare(`
        INSERT OR IGNORE INTO contract_apostilamentos (
          id, contract_id, numero, tipo, data_emissao, impacto_financeiro_mensal, descricao
        ) VALUES (?, 'contrato-69-2025', ?, 'dotacao_orcamentaria', ?, 0, ?)
      `).run(
        ap.id,
        ap.numero,
        ap.data,
        `Troca de dotação no importe de R$ ${ap.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}, conforme requerimento da Secretaria Municipal de Saúde (Cláusula 7ª do Contrato 69/2025; art. 136 da Lei 14.133/2021).`
      );
    }
  } catch (e) {
    console.error('Erro ao popular dados do contrato 69/2025:', e);
  }
}


const DEMO_USER_ID = /^usr-(admin|gestor|auditor|med-.+|enf-.+|dent-.+|acs-.+)$/;

const USERS_DDL = (name: string) => `
  CREATE TABLE ${name} (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE, -- login
    cargo TEXT NOT NULL DEFAULT 'Operador do Sistema',
    perfil TEXT NOT NULL DEFAULT 'padrao' CHECK (perfil IN ('dev', 'padrao')),
    senha_hash TEXT NOT NULL,
    ativo INTEGER NOT NULL DEFAULT 1,
    trocar_senha INTEGER NOT NULL DEFAULT 0,
    tentativas_falhas INTEGER NOT NULL DEFAULT 0,
    bloqueado_ate TEXT,
    ultimo_login TEXT,
    criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    unidades_autorizadas TEXT -- JSON array of unit_ids
  )`;

/**
 * Migração idempotente da tabela users: senha em texto puro -> senha_hash (bcrypt),
 * perfis dev|padrao. Usuários demo são removidos; usuários reais antigos viram "padrao"
 * com troca de senha obrigatória.
 */
function migrateUsers() {
  const cols = db.prepare('PRAGMA table_info(users)').all() as any[];
  if (cols.length === 0) {
    db.exec(USERS_DDL('users'));
    return;
  }
  if (cols.some((c) => c.name === 'senha_hash')) return;

  const old = db.prepare('SELECT * FROM users').all() as any[];
  db.pragma('foreign_keys = OFF');
  try {
    db.transaction(() => {
      db.exec(USERS_DDL('users_novo'));
      const ins = db.prepare(`
        INSERT OR IGNORE INTO users_novo (id, nome, email, cargo, perfil, senha_hash, trocar_senha, unidades_autorizadas)
        VALUES (?, ?, ?, ?, 'padrao', ?, 1, ?)
      `);
      for (const u of old) {
        if (DEMO_USER_ID.test(u.id)) continue;
        ins.run(u.id, u.nome, String(u.email).toLowerCase(), u.cargo || 'Operador do Sistema',
          bcrypt.hashSync(String(u.senha || crypto.randomUUID()), 12), u.unidades_autorizadas || '[]');
      }
      db.exec('DROP TABLE users; ALTER TABLE users_novo RENAME TO users;');
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}
