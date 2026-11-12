import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { calculateMonthlyTarget } from '../domain/redistribution';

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

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      cargo TEXT NOT NULL DEFAULT 'Operador do Sistema',
      perfil TEXT NOT NULL DEFAULT 'operador',
      senha TEXT NOT NULL DEFAULT '123456',
      unidades_autorizadas TEXT -- JSON array of unit_ids
    );

    CREATE INDEX IF NOT EXISTS idx_vinculos_competencia ON vinculos_mensais(competencia_id);
    CREATE INDEX IF NOT EXISTS idx_producoes_meta ON producoes_semanais(vinculo_meta_id);
    CREATE INDEX IF NOT EXISTS idx_metas_vinculo ON vinculo_metas(vinculo_id);
    CREATE INDEX IF NOT EXISTS idx_metas_team ON vinculo_metas(team_id);
    CREATE INDEX IF NOT EXISTS idx_audit_entidade ON audit_logs(entidade, entidade_id);
  `);

  // Ensure users table supports single 'operador' perfil with cargo and individual senha
  try {
    // Check if table needs upgrade from old check constraint
    const tableInfo = db.prepare("PRAGMA table_info(users)").all() as any[];
    const hasCargo = tableInfo.some((col) => col.name === 'cargo');
    const hasSenha = tableInfo.some((col) => col.name === 'senha');
    if (!hasCargo || !hasSenha) {
      db.pragma('foreign_keys = OFF');
      db.exec(`
        CREATE TABLE IF NOT EXISTS users_temp (
          id TEXT PRIMARY KEY,
          nome TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          cargo TEXT NOT NULL DEFAULT 'Operador do Sistema',
          perfil TEXT NOT NULL DEFAULT 'operador',
          senha TEXT NOT NULL DEFAULT '123456',
          unidades_autorizadas TEXT
        );
        INSERT OR IGNORE INTO users_temp (id, nome, email, cargo, perfil, senha, unidades_autorizadas)
        SELECT id, nome, email, 'Operador do Sistema', 'operador', '123456', unidades_autorizadas FROM users;
        DROP TABLE users;
        ALTER TABLE users_temp RENAME TO users;
      `);
      db.pragma('foreign_keys = ON');
    }
    // Enforce perfil = 'operador' on all existing users
    db.prepare("UPDATE users SET perfil = 'operador' WHERE perfil != 'operador'").run();
  } catch (e) {
    console.error('Erro na migração da tabela users:', e);
  }

  // Schema enhancements for Contratos & Convênios
  try { db.exec(`ALTER TABLE contracts ADD COLUMN tipo TEXT DEFAULT 'contrato_gestao'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN entidade TEXT DEFAULT 'Instituto de Apoio à Saúde Pública / OSS'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN cnpj TEXT DEFAULT '18.924.512/0001-44'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN gestor_responsavel TEXT DEFAULT 'Coordenação de Planejamento e Controle / SMS Ubatuba'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN status_vigencia TEXT DEFAULT 'vigente'`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN valor_global REAL DEFAULT 28450000`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN valor_mensal REAL DEFAULT 2370833.33`); } catch {}
  try { db.exec(`ALTER TABLE contracts ADD COLUMN plano_trabalho TEXT DEFAULT 'Plano de Trabalho Operacional 2025-2027: Gestão e operacionalização das ações e serviços de Atenção Primária, Especializada, eMulti e Visitas Domiciliares em 4 Lotes Municipais de Ubatuba.'`); } catch {}
  try { db.exec(`ALTER TABLE meta_modelos ADD COLUMN contrato_id TEXT DEFAULT 'contrato-69-2025'`); } catch {}
  try { db.exec(`ALTER TABLE meta_modelo_itens ADD COLUMN contrato_id TEXT DEFAULT 'contrato-69-2025'`); } catch {}

  // Seed initial TR, Aditivo, and Apostilamento for contrato-69-2025 if not present
  try {
    const trExists = db.prepare('SELECT id FROM contract_termo_referencia WHERE contract_id = ?').get('contrato-69-2025');
    if (!trExists) {
      db.prepare(`
        INSERT INTO contract_termo_referencia (
          id, contract_id, numero_tr, data_aprovacao, responsavel_elaboracao,
          objeto_detalhado, justificativa_interesse_publico, diretrizes_atendimento,
          criterios_avaliacao, matriz_riscos, link_documento
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'tr-contrato-69-2025',
        'contrato-69-2025',
        'TR nº 14/2024 - SMS Ubatuba',
        '2024-11-20',
        'Comissão Especial de Planejamento e Regulação da SMS Ubatuba',
        'Operacionalização e execução das ações e serviços públicos de Atenção Primária, Atenção Especializada, Urgência e Vigilância nos 4 Lotes Municipais.',
        'Garantia do acesso universal, integral e contínuo ao SUS para a população de Ubatuba, em consonância com o Plano Municipal de Saúde.',
        'Acolhimento humanizado com classificação de risco, atendimento territorializado na ESF, monitoramento contínuo de ACS com população vinculada e registro no e-SUS APS.',
        'Indicador de cumprimento mínimo de 85% das metas físicas pactuadas quadrimestralmente, apuração semanal com redistribuição e auditoria periódica de produção.',
        'Riscos mapeados: sazonalidade populacional na temporada de verão, descontinuidade de insumos e rotatividade de profissionais médicos.',
        'https://ubatuba.sp.gov.br/diario-oficial/tr-14-2024-sms'
      );
    }

    const aditivoExists = db.prepare('SELECT id FROM contract_aditivos WHERE contract_id = ?').get('contrato-69-2025');
    if (!aditivoExists) {
      db.prepare(`
        INSERT INTO contract_aditivos (
          id, contract_id, numero, tipo, data_assinatura, vigencia_inicio, vigencia_fim,
          valor_acrescimo, valor_supressao, novo_valor_global, novo_valor_mensal,
          parecer_juridico, publicacao_diario, objeto_justificativa
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'ta-01-contrato-69-2025',
        'contrato-69-2025',
        '1º Termo Aditivo',
        'prorrogacao_vigencia',
        '2025-06-15',
        '2025-07-01',
        '2027-12-31',
        1200000.00,
        0,
        29650000.00,
        2470833.33,
        'Parecer Jurídico PG nº 341/2025',
        'Diário Oficial de Ubatuba - Edição 2045 de 18/06/2025',
        'Prorrogação de prazo e inclusão de equipes eMulti e ampliação da cobertura na Atenção Primária à Saúde.'
      );
    }

    const apostilamentoExists = db.prepare('SELECT id FROM contract_apostilamentos WHERE contract_id = ?').get('contrato-69-2025');
    if (!apostilamentoExists) {
      db.prepare(`
        INSERT INTO contract_apostilamentos (
          id, contract_id, numero, tipo, data_emissao, indice_reajuste,
          percentual_reajuste, impacto_financeiro_mensal, dotacao_orcamentaria,
          descricao, responsavel_registro
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'ap-01-contrato-69-2025',
        'contrato-69-2025',
        'Apostilamento nº 01/2025',
        'reajuste_indice',
        '2025-04-01',
        'IPCA/IBGE Acumulado (4,51%)',
        4.51,
        106924.58,
        'Dotação Orçamentária: 10.301.0012.2045 - Fonte 01.300.0000 (Fundo Municipal de Saúde)',
        'Aplicação de reajuste anual de preços por índice oficial expressamente pactuado na Cláusula 12ª do Contrato de Gestão 69/2025 (Art. 136, Lei 14.133/2021).',
        'Departamento de Contabilidade e Finanças da SMS'
      );
    }
  } catch (e) {
    console.error('Erro ao popular TR/Aditivo/Apostilamento iniciais:', e);
  }

  // Metas do sistema pertencem estritamente aos Contratos & Convênios, Termos Aditivos e Apostilamentos.
  // Conforme diretriz institucional: NUNCA inventar metas arbitrárias para cargos sem respaldo contratual.

  try {
    // Ensure initial operators exist with custom cargos, logins, and passwords
    const operatorCount = db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number };
    if (operatorCount.c <= 4) {
      const defaultOperators = [
        { id: 'usr-admin', nome: 'Carlos Eduardo Silveira', email: 'admin', cargo: 'Coordenador Geral', senha: 'admin' },
        { id: 'usr-med-fernanda', nome: 'Dra. Fernanda Lins Albuquerque', email: 'fernanda.lins', cargo: 'Médica Especialista', senha: '123' },
        { id: 'usr-med-carlos', nome: 'Dr. Carlos Eduardo Meirelles', email: 'carlos.meirelles', cargo: 'Médico da ESF', senha: '123' },
        { id: 'usr-enf-juliana', nome: 'Enfª Juliana Prado Silveira', email: 'juliana.prado', cargo: 'Enfermeira de Família', senha: '123' },
        { id: 'usr-dent-marina', nome: 'Dra. Marina Castro Bueno', email: 'marina.castro', cargo: 'Cirurgiã Dentista', senha: '123' },
        { id: 'usr-acs-luciana', nome: 'Luciana Aparecida dos Santos', email: 'luciana.santos', cargo: 'Agente Comunitário de Saúde', senha: '123' },
        { id: 'usr-acs-marcos', nome: 'Marcos Vinicius de Oliveira', email: 'marcos.oliveira', cargo: 'Agente Comunitário de Saúde', senha: '123' },
        { id: 'usr-gestor', nome: 'Mariana Alencar Ribeiro', email: 'gestor', cargo: 'Gestor do Contrato', senha: '123' },
        { id: 'usr-auditor', nome: 'Roberto Albuquerque', email: 'auditor', cargo: 'Auditor Interno de Saúde', senha: '123' },
      ];

      for (const op of defaultOperators) {
        db.prepare(`
          INSERT INTO users (id, nome, email, cargo, perfil, senha, unidades_autorizadas)
          VALUES (?, ?, ?, ?, 'operador', ?, '[]')
          ON CONFLICT(id) DO UPDATE SET
            nome = excluded.nome,
            email = excluded.email,
            cargo = excluded.cargo,
            perfil = 'operador',
            senha = excluded.senha
        `).run(op.id, op.nome, op.email, op.cargo, op.senha);
      }
    }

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

  seedInitialData();
}

function seedInitialData() {
  const contractCount = db.prepare('SELECT COUNT(*) as count FROM contracts').get() as { count: number };
  if (contractCount.count > 0) {
    return; // Already initialized
  }

  const tx = db.transaction(() => {
    // 1. Contract & Lots (Contrato 69/2025 de Ubatuba)
    db.prepare(`
      INSERT INTO contracts (id, numero_processo, titulo, vigencia_inicio, vigencia_fim, documento_referencia)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      'contrato-69-2025',
      'Processo Adm. 142/2025',
      'Contrato de Gestão 69/2025 - SMS Ubatuba',
      '2025-01-01',
      '2027-12-31',
      'Termo de Referência SMS Ubatuba e Anexo de Metas da Rede Municipal de Saúde'
    );

    const lots = [
      { id: 'lote-1', num: 'I', area: 'Atenção Primária à Saúde' },
      { id: 'lote-2', num: 'II', area: 'Atenção Especializada' },
      { id: 'lote-3', num: 'III', area: 'Rede de Urgência e Emergência' },
      { id: 'lote-4', num: 'IV', area: 'Proteção e Bem-Estar Animal' },
    ];
    for (const l of lots) {
      db.prepare(`INSERT INTO contract_lots (id, contract_id, numero, area) VALUES (?, ?, ?, ?)`).run(
        l.id,
        'contrato-69-2025',
        l.num,
        l.area
      );
    }

    // 2. Cargos
    const cargosList = [
      { id: 'cargo-acs', nome: 'Agente Comunitário de Saúde', cbo: '515105', is_acs: 1 },
      { id: 'cargo-medico-esf', nome: 'Médico da ESF', cbo: '225142', is_acs: 0 },
      { id: 'cargo-enfermeiro-esf', nome: 'Enfermeiro da ESF', cbo: '223565', is_acs: 0 },
      { id: 'cargo-dentista-esb', nome: 'Cirurgião Dentista da ESB', cbo: '223208', is_acs: 0 },
      { id: 'cargo-tec-enf', nome: 'Técnico de Enfermagem', cbo: '322205', is_acs: 0 },
      { id: 'cargo-fisioterapeuta-emulti', nome: 'Fisioterapeuta eMulti', cbo: '223605', is_acs: 0 },
      { id: 'cargo-cardiologista', nome: 'Médico Cardiologista', cbo: '225120', is_acs: 0 },
    ];
    for (const c of cargosList) {
      db.prepare(`INSERT INTO cargos (id, nome, cbo, is_acs) VALUES (?, ?, ?, ?)`).run(
        c.id,
        c.nome,
        c.cbo,
        c.is_acs
      );
    }

    // 3. Units (Ubatuba Health Units)
    const unitsList = [
      { id: 'unit-pereque-acu', nome: 'UBS Perequê-Açu', cnes: '2080121', tipo: 'Atenção Básica', lote: 'lote-1' },
      { id: 'unit-centro', nome: 'UBS Centro', cnes: '2080130', tipo: 'Atenção Básica', lote: 'lote-1' },
      { id: 'unit-maranduba', nome: 'UBS Maranduba', cnes: '2080148', tipo: 'Atenção Básica', lote: 'lote-1' },
      { id: 'unit-ipiranguinha', nome: 'UBS Ipiranguinha', cnes: '2080156', tipo: 'Atenção Básica', lote: 'lote-1' },
      { id: 'unit-itamambuca', nome: 'UBS Itamambuca', cnes: '2080164', tipo: 'Atenção Básica', lote: 'lote-1' },
      { id: 'unit-cem', nome: 'Centro de Especialidades Médicas (CEM)', cnes: '2080202', tipo: 'Atenção Especializada', lote: 'lote-2' },
      { id: 'unit-upa', nome: 'UPA Maranduba 24h', cnes: '2080318', tipo: 'Urgência e Emergência', lote: 'lote-3' },
      { id: 'unit-ccz', nome: 'Centro de Controle de Zoonoses (CCZ)', cnes: '2080400', tipo: 'Vigilância e Proteção Animal', lote: 'lote-4' },
    ];
    for (const u of unitsList) {
      db.prepare(`INSERT INTO units (id, nome, cnes, tipo_servico, situacao, lote_id) VALUES (?, ?, ?, ?, 'ativo', ?)`).run(
        u.id,
        u.nome,
        u.cnes,
        u.tipo,
        u.lote
      );
    }

    // 4. Teams
    const teamsList = [
      { id: 'team-pereque-1', unit_id: 'unit-pereque-acu', nome: 'Equipe ESF Perequê-Açu I', local: 'EQP-01', ine: '0001423851', tipo: 'ESF' },
      { id: 'team-pereque-esb', unit_id: 'unit-pereque-acu', nome: 'Equipe ESB Perequê-Açu', local: 'ESB-01', ine: '0001423860', tipo: 'ESB' },
      { id: 'team-centro-1', unit_id: 'unit-centro', nome: 'Equipe ESF Centro Histórico', local: 'EQP-02', ine: '0001509123', tipo: 'ESF' },
      { id: 'team-maranduba-1', unit_id: 'unit-maranduba', nome: 'Equipe ESF Maranduba Sul', local: 'EQP-03', ine: '0001518290', tipo: 'ESF' },
      { id: 'team-emulti-norte', unit_id: 'unit-pereque-acu', nome: 'Equipe eMulti Norte', local: 'EMULTI-01', ine: '0001602410', tipo: 'eMulti' },
      { id: 'team-cem-ambulatorio', unit_id: 'unit-cem', nome: 'Ambulatório de Especialidades', local: 'AMB-01', ine: '0001705120', tipo: 'Especialidades' },
    ];
    for (const t of teamsList) {
      db.prepare(`INSERT INTO teams (id, unit_id, nome, codigo_local, ine, tipo) VALUES (?, ?, ?, ?, ?, ?)`).run(
        t.id,
        t.unit_id,
        t.nome,
        t.local,
        t.ine,
        t.tipo
      );
    }

    // 5. Meta Model
    db.prepare(`
      INSERT INTO meta_modelos (id, versao, descricao, vigencia_inicio, vigencia_fim)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      'modelo-base-2026',
      'v1.0 - Referência 2026',
      'Metas de Referência do Contrato 69/2025 para Atenção Primária e Especializada',
      '2026-01-01',
      '2026-12-31'
    );

    // Meta items
    // ACS Items (40h): Visita domiciliar (semanal 40), Grupo educativo (mensal 2), Reunião de equipe (mensal 4), Demandas da unidade (sem quota), Total informado (resumo)
    const acsItems = [
      { id: 'item-acs-visita', cargo: 'cargo-acs', cod: 'ACS-01', desc: 'Visita domiciliar', nat: 'individual', per: 'semanal', qtd: 40, resumo: 0, ordem: 1 },
      { id: 'item-acs-grupo', cargo: 'cargo-acs', cod: 'ACS-02', desc: 'Grupo educativo', nat: 'individual', per: 'mensal', qtd: 2, resumo: 0, ordem: 2 },
      { id: 'item-acs-reuniao', cargo: 'cargo-acs', cod: 'ACS-03', desc: 'Reunião de equipe', nat: 'individual', per: 'mensal', qtd: 4, resumo: 0, ordem: 3 },
      { id: 'item-acs-demandas', cargo: 'cargo-acs', cod: 'ACS-04', desc: 'Demandas da unidade', nat: 'individual', per: 'mensal', qtd: null, resumo: 0, ordem: 4 },
      { id: 'item-acs-total', cargo: 'cargo-acs', cod: 'ACS-TOT', desc: 'Total informado na referência', nat: 'individual', per: 'mensal', qtd: 166, resumo: 1, ordem: 5 },
    ];

    // Médico ESF Items (40h)
    const medItems = [
      { id: 'item-med-consultas', cargo: 'cargo-medico-esf', cod: 'MED-01', desc: 'Consultas médicas agendadas e demanda espontânea', nat: 'individual', per: 'semanal', qtd: 80, resumo: 0, ordem: 1 },
      { id: 'item-med-visitas', cargo: 'cargo-medico-esf', cod: 'MED-02', desc: 'Atendimento domiciliar', nat: 'individual', per: 'mensal', qtd: 8, resumo: 0, ordem: 2 },
      { id: 'item-med-reuniao', cargo: 'cargo-medico-esf', cod: 'MED-03', desc: 'Reunião de equipe', nat: 'individual', per: 'mensal', qtd: 4, resumo: 0, ordem: 3 },
    ];

    // Enfermeiro ESF Items (40h)
    const enfItems = [
      { id: 'item-enf-consultas', cargo: 'cargo-enfermeiro-esf', cod: 'ENF-01', desc: 'Consultas de enfermagem e procedimentos clínicos', nat: 'individual', per: 'semanal', qtd: 60, resumo: 0, ordem: 1 },
      { id: 'item-enf-visitas', cargo: 'cargo-enfermeiro-esf', cod: 'ENF-02', desc: 'Visitas domiciliares de enfermagem', nat: 'individual', per: 'semanal', qtd: 5, resumo: 0, ordem: 2 },
      { id: 'item-enf-reuniao', cargo: 'cargo-enfermeiro-esf', cod: 'ENF-03', desc: 'Reunião de equipe', nat: 'individual', per: 'mensal', qtd: 4, resumo: 0, ordem: 3 },
    ];

    // Cirurgião Dentista ESB Items (40h)
    const dentItems = [
      { id: 'item-dent-atendimentos', cargo: 'cargo-dentista-esb', cod: 'ODONT-01', desc: 'Atendimentos odontológicos / primeiras consultas', nat: 'individual', per: 'semanal', qtd: 35, resumo: 0, ordem: 1 },
      { id: 'item-dent-procedimentos', cargo: 'cargo-dentista-esb', cod: 'ODONT-02', desc: 'Procedimentos clínicos odontológicos', nat: 'individual', per: 'semanal', qtd: 70, resumo: 0, ordem: 2 },
      { id: 'item-dent-reuniao', cargo: 'cargo-dentista-esb', cod: 'ODONT-03', desc: 'Reunião de equipe', nat: 'individual', per: 'mensal', qtd: 4, resumo: 0, ordem: 3 },
    ];

    // Team goal (Reunião mensal eMulti - cadastrada 1 única vez por equipe)
    const teamItems = [
      { id: 'item-team-reuniao-emulti', cargo: null, cod: 'EMULTI-MAT', desc: 'Reunião mensal de matriciamento eMulti', nat: 'equipe', per: 'mensal', qtd: 2, resumo: 0, ordem: 1, tipo_equipe: 'eMulti' },
    ];

    const allModelItems = [...acsItems, ...medItems, ...enfItems, ...dentItems, ...teamItems];
    for (const item of allModelItems) {
      db.prepare(`
        INSERT INTO meta_modelo_itens (id, modelo_id, cargo_id, tipo_equipe, codigo_atividade, descricao_atividade, natureza, periodicidade, quantidade_referencia, is_total_resumo, ordem)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        item.id,
        'modelo-base-2026',
        item.cargo,
        (item as any).tipo_equipe || null,
        item.cod,
        item.desc,
        item.nat,
        item.per,
        item.qtd,
        item.resumo,
        item.ordem
      );
    }

    // 6. Users - perfil único de 'operador', múltiplos usuários por cargo com login e senha individuais
    const usersList = [
      { id: 'usr-admin', nome: 'Carlos Eduardo Silveira', email: 'admin', cargo: 'Coordenador Geral', senha: 'admin', unidades: '[]' },
      { id: 'usr-med-fernanda', nome: 'Dra. Fernanda Lins Albuquerque', email: 'fernanda.lins', cargo: 'Médica Especialista', senha: '123', unidades: '[]' },
      { id: 'usr-med-carlos', nome: 'Dr. Carlos Eduardo Meirelles', email: 'carlos.meirelles', cargo: 'Médico da ESF', senha: '123', unidades: '[]' },
      { id: 'usr-enf-juliana', nome: 'Enfª Juliana Prado Silveira', email: 'juliana.prado', cargo: 'Enfermeira de Família', senha: '123', unidades: '[]' },
      { id: 'usr-dent-marina', nome: 'Dra. Marina Castro Bueno', email: 'marina.castro', cargo: 'Cirurgiã Dentista', senha: '123', unidades: '[]' },
      { id: 'usr-acs-luciana', nome: 'Luciana Aparecida dos Santos', email: 'luciana.santos', cargo: 'Agente Comunitário de Saúde', senha: '123', unidades: '[]' },
      { id: 'usr-acs-marcos', nome: 'Marcos Vinicius de Oliveira', email: 'marcos.oliveira', cargo: 'Agente Comunitário de Saúde', senha: '123', unidades: '[]' },
      { id: 'usr-gestor', nome: 'Mariana Alencar Ribeiro', email: 'gestor', cargo: 'Gestor do Contrato', senha: '123', unidades: '[]' },
      { id: 'usr-auditor', nome: 'Roberto Albuquerque', email: 'auditor', cargo: 'Auditor Interno de Saúde', senha: '123', unidades: '[]' },
    ];
    for (const u of usersList) {
      db.prepare(`INSERT INTO users (id, nome, email, cargo, perfil, senha, unidades_autorizadas) VALUES (?, ?, ?, ?, 'operador', ?, ?)`).run(
        u.id,
        u.nome,
        u.email,
        u.cargo,
        u.senha,
        u.unidades
      );
    }

    // 7. Initial Competências: Janeiro/2026 and Fevereiro/2026
    db.prepare(`
      INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('2026-01', 'Janeiro/2026', 2026, 1, 'aberta', 'contrato-69-2025', 'modelo-base-2026');

    db.prepare(`
      INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('2026-02', 'Fevereiro/2026', 2026, 2, 'em_preparacao', 'contrato-69-2025', 'modelo-base-2026');

    // 8. Professionals & Monthly Vínculos for Janeiro/2026
    const profsList = [
      { id: 'prof-acs-luciana', nome: 'Luciana Aparecida dos Santos' },
      { id: 'prof-acs-marcos', nome: 'Marcos Vinicius de Oliveira' },
      { id: 'prof-acs-camila', nome: 'Camila Fernandes da Costa' },
      { id: 'prof-acs-rodrigo', nome: 'Rodrigo Barbosa Mendes' },
      { id: 'prof-med-carlos', nome: 'Dr. Carlos Eduardo Meirelles' },
      { id: 'prof-enf-juliana', nome: 'Enfª. Juliana Prado Silveira' },
      { id: 'prof-dent-marina', nome: 'Dra. Marina Castro Bueno' },
      { id: 'prof-med-fernanda-multi', nome: 'Dra. Fernanda Lins Albuquerque' }, // Multiple bindings demonstration
    ];
    for (const p of profsList) {
      db.prepare(`INSERT INTO professionals (id, nome_completo, situacao) VALUES (?, ?, 'ativo')`).run(p.id, p.nome);
    }

    // Vínculos for Janeiro/2026:
    // ACS 1 (Luciana): UBS Perequê-Açu, Equipe Perequê I, População: 720
    // ACS 2 (Marcos): UBS Perequê-Açu, Equipe Perequê I, População: NULL (não informada)
    // ACS 3 (Camila): UBS Perequê-Açu, Equipe Perequê I, População: 0 (explicitamente 0)
    // ACS 4 (Rodrigo): UBS Centro, Equipe Centro, População: 645
    // Médico (Dr. Carlos): UBS Perequê-Açu, 40h
    // Enfermeira (Juliana): UBS Perequê-Açu, 40h
    // Dentista (Dra. Marina): UBS Perequê-Açu, 40h
    // Dra. Fernanda: Vínculo 1: UBS Perequê-Açu (20h) + Vínculo 2: CEM Especialidades (20h)
    const vinculosList = [
      { id: 'vinc-acs-luciana-jan', comp: '2026-01', prof: 'prof-acs-luciana', unit: 'unit-pereque-acu', team: 'team-pereque-1', cargo: 'cargo-acs', ch: 40, pop: 720 },
      { id: 'vinc-acs-marcos-jan', comp: '2026-01', prof: 'prof-acs-marcos', unit: 'unit-pereque-acu', team: 'team-pereque-1', cargo: 'cargo-acs', ch: 40, pop: null },
      { id: 'vinc-acs-camila-jan', comp: '2026-01', prof: 'prof-acs-camila', unit: 'unit-pereque-acu', team: 'team-pereque-1', cargo: 'cargo-acs', ch: 40, pop: 0 },
      { id: 'vinc-acs-rodrigo-jan', comp: '2026-01', prof: 'prof-acs-rodrigo', unit: 'unit-centro', team: 'team-centro-1', cargo: 'cargo-acs', ch: 40, pop: 645 },
      { id: 'vinc-med-carlos-jan', comp: '2026-01', prof: 'prof-med-carlos', unit: 'unit-pereque-acu', team: 'team-pereque-1', cargo: 'cargo-medico-esf', ch: 40, pop: null },
      { id: 'vinc-enf-juliana-jan', comp: '2026-01', prof: 'prof-enf-juliana', unit: 'unit-pereque-acu', team: 'team-pereque-1', cargo: 'cargo-enfermeiro-esf', ch: 40, pop: null },
      { id: 'vinc-dent-marina-jan', comp: '2026-01', prof: 'prof-dent-marina', unit: 'unit-pereque-acu', team: 'team-pereque-esb', cargo: 'cargo-dentista-esb', ch: 40, pop: null },
      { id: 'vinc-fernanda-esf-jan', comp: '2026-01', prof: 'prof-med-fernanda-multi', unit: 'unit-pereque-acu', team: 'team-pereque-1', cargo: 'cargo-medico-esf', ch: 20, pop: null },
      { id: 'vinc-fernanda-cem-jan', comp: '2026-01', prof: 'prof-med-fernanda-multi', unit: 'unit-cem', team: 'team-cem-ambulatorio', cargo: 'cargo-cardiologista', ch: 20, pop: null },
    ];

    for (const v of vinculosList) {
      db.prepare(`
        INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, team_id, cargo_id, carga_horaria)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(v.id, v.comp, v.prof, v.unit, v.team, v.cargo, v.ch);

      if (v.cargo === 'cargo-acs') {
        db.prepare(`
          INSERT INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by)
          VALUES (?, ?, ?, ?, 'Carga Inicial')
        `).run(`pop-${v.id}`, v.id, v.comp, v.pop);
      }
    }

    // Attach Metas for each vínculo based on meta items
    for (const v of vinculosList) {
      const items = db.prepare(`SELECT * FROM meta_modelo_itens WHERE cargo_id = ? ORDER BY ordem`).all(v.cargo) as any[];
      for (const item of items) {
        const metaMensal = calculateMonthlyTarget(item.quantidade_referencia, item.periodicidade) ?? 0;
        const vmId = `vm-${v.id}-${item.id}`;
        db.prepare(`
          INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
          VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          vmId,
          v.comp,
          v.id,
          item.id,
          item.descricao_atividade,
          item.periodicidade,
          item.quantidade_referencia,
          metaMensal,
          item.is_total_resumo,
          item.ordem
        );
      }
    }

    // Attach Team Goal (Reunião eMulti) registered once for the eMulti team!
    const emultiItem = db.prepare(`SELECT * FROM meta_modelo_itens WHERE natureza = 'equipe' LIMIT 1`).get() as any;
    if (emultiItem) {
      db.prepare(`
        INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
        VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        'vm-team-emulti-norte-jan',
        '2026-01',
        'team-emulti-norte',
        emultiItem.id,
        emultiItem.descricao_atividade,
        emultiItem.periodicidade,
        emultiItem.quantidade_referencia,
        emultiItem.quantidade_referencia,
        0,
        emultiItem.ordem
      );
    }

    // 9. Initial Production Data for demonstration matching prompt examples:
    // For Luciana (ACS), meta visita is 160 (40/semana):
    // S1 = 15 (as in prompt test case 2: S1 = 15 -> projected S2 = 49, S3 = 48, S4 = 48)
    const lucianaVisitaMeta = db.prepare(`
      SELECT id FROM vinculo_metas WHERE vinculo_id = 'vinc-acs-luciana-jan' AND descricao_atividade = 'Visita domiciliar'
    `).get() as { id: string } | undefined;

    if (lucianaVisitaMeta) {
      db.prepare(`
        INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(`prod-${lucianaVisitaMeta.id}-s1`, '2026-01', lucianaVisitaMeta.id, 1, 15, 'Sincronização Inicial');
    }

    // For Marcos (ACS): S1 = 15, S2 = 0 (as in prompt test case 3: S3 = 73, S4 = 72)
    const marcosVisitaMeta = db.prepare(`
      SELECT id FROM vinculo_metas WHERE vinculo_id = 'vinc-acs-marcos-jan' AND descricao_atividade = 'Visita domiciliar'
    `).get() as { id: string } | undefined;

    if (marcosVisitaMeta) {
      db.prepare(`
        INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by)
        VALUES (?, ?, ?, 1, 15, 'Sincronização Inicial')
      `).run(`prod-${marcosVisitaMeta.id}-s1`, '2026-01', marcosVisitaMeta.id);

      db.prepare(`
        INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by)
        VALUES (?, ?, ?, 2, 0, 'Sincronização Inicial')
      `).run(`prod-${marcosVisitaMeta.id}-s2`, '2026-01', marcosVisitaMeta.id);
    }

    // For Dr. Carlos (Médico):
    const drCarlosConsultasMeta = db.prepare(`
      SELECT id FROM vinculo_metas WHERE vinculo_id = 'vinc-med-carlos-jan' AND descricao_atividade LIKE 'Consultas%'
    `).get() as { id: string } | undefined;

    if (drCarlosConsultasMeta) {
      db.prepare(`
        INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by)
        VALUES (?, ?, ?, 1, 78, 'Sincronização Inicial')
      `).run(`prod-${drCarlosConsultasMeta.id}-s1`, '2026-01', drCarlosConsultasMeta.id);

      db.prepare(`
        INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by)
        VALUES (?, ?, ?, 2, 82, 'Sincronização Inicial')
      `).run(`prod-${drCarlosConsultasMeta.id}-s2`, '2026-01', drCarlosConsultasMeta.id);
    }

    // Initial audit log
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, user_nome, acao, entidade, entidade_id, valor_anterior, valor_novo, justificativa)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'log-init',
      'usr-admin',
      'Coordenação SMS Ubatuba',
      'INICIALIZACAO',
      'SISTEMA',
      'SMS-UBATUBA',
      null,
      'Estrutura do Contrato 69/2025 inicializada',
      'Configuração padrão da rede'
    );
  });

  tx();
}
