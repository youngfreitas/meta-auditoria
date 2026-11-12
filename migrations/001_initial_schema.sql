-- Migração PostgreSQL inicial para produção
-- Sistema de Gestão e Metas de Saúde - Secretaria Municipal de Saúde de Ubatuba
-- Contrato de Gestão 69/2025 e sucessivos

CREATE TABLE IF NOT EXISTS contracts (
    id VARCHAR(64) PRIMARY KEY,
    numero_processo VARCHAR(100) NOT NULL,
    titulo VARCHAR(255) NOT NULL,
    vigencia_inicio DATE NOT NULL,
    vigencia_fim DATE NOT NULL,
    documento_referencia TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS contract_lots (
    id VARCHAR(64) PRIMARY KEY,
    contract_id VARCHAR(64) NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
    numero VARCHAR(10) NOT NULL, -- I, II, III, IV
    area VARCHAR(150) NOT NULL
);

CREATE TABLE IF NOT EXISTS competencias (
    id VARCHAR(20) PRIMARY KEY, -- ex: '2026-01'
    nome VARCHAR(50) NOT NULL,  -- ex: 'Janeiro/2026'
    ano INTEGER NOT NULL,
    mes INTEGER NOT NULL,
    estado VARCHAR(20) NOT NULL CHECK (estado IN ('em_preparacao', 'aberta', 'encerrada')),
    contrato_id VARCHAR(64) NOT NULL REFERENCES contracts(id),
    meta_versao_id VARCHAR(64) NOT NULL,
    encerrada_em TIMESTAMP WITH TIME ZONE,
    encerrada_por VARCHAR(150)
);

CREATE TABLE IF NOT EXISTS units (
    id VARCHAR(64) PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    cnes VARCHAR(7), -- 7 dígitos numéricos preservando zeros
    tipo_servico VARCHAR(100) NOT NULL,
    situacao VARCHAR(20) NOT NULL DEFAULT 'ativo' CHECK (situacao IN ('ativo', 'inativo')),
    lote_id VARCHAR(64) NOT NULL REFERENCES contract_lots(id)
);

CREATE TABLE IF NOT EXISTS teams (
    id VARCHAR(64) PRIMARY KEY,
    unit_id VARCHAR(64) NOT NULL REFERENCES units(id) ON DELETE CASCADE,
    nome VARCHAR(150) NOT NULL,
    codigo_local VARCHAR(50),
    ine VARCHAR(10), -- 10 dígitos numéricos preservando zeros
    tipo VARCHAR(50) NOT NULL -- ESF, ESB, eMulti, EMAD, Outro
);

CREATE TABLE IF NOT EXISTS cargos (
    id VARCHAR(64) PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    cbo VARCHAR(10),
    is_acs INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS professionals (
    id VARCHAR(64) PRIMARY KEY,
    nome_completo VARCHAR(200) NOT NULL,
    situacao VARCHAR(20) NOT NULL DEFAULT 'ativo' CHECK (situacao IN ('ativo', 'inativo'))
);

CREATE TABLE IF NOT EXISTS vinculos_mensais (
    id VARCHAR(100) PRIMARY KEY,
    competencia_id VARCHAR(20) NOT NULL REFERENCES competencias(id) ON DELETE CASCADE,
    professional_id VARCHAR(64) NOT NULL REFERENCES professionals(id),
    unit_id VARCHAR(64) NOT NULL REFERENCES units(id),
    team_id VARCHAR(64) REFERENCES teams(id),
    cargo_id VARCHAR(64) NOT NULL REFERENCES cargos(id),
    carga_horaria INTEGER NOT NULL DEFAULT 40,
    data_entrada DATE,
    data_saida DATE,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS acs_populacao (
    id VARCHAR(100) PRIMARY KEY,
    vinculo_id VARCHAR(100) NOT NULL UNIQUE REFERENCES vinculos_mensais(id) ON DELETE CASCADE,
    competencia_id VARCHAR(20) NOT NULL REFERENCES competencias(id),
    populacao INTEGER, -- NULL = não informado, 0 = explicitamente zero
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(150)
);

CREATE TABLE IF NOT EXISTS meta_modelos (
    id VARCHAR(64) PRIMARY KEY,
    versao VARCHAR(50) NOT NULL,
    descricao TEXT NOT NULL,
    vigencia_inicio DATE NOT NULL,
    vigencia_fim DATE NOT NULL
);

CREATE TABLE IF NOT EXISTS meta_modelo_itens (
    id VARCHAR(64) PRIMARY KEY,
    modelo_id VARCHAR(64) NOT NULL REFERENCES meta_modelos(id) ON DELETE CASCADE,
    cargo_id VARCHAR(64) REFERENCES cargos(id),
    tipo_equipe VARCHAR(50),
    codigo_atividade VARCHAR(50) NOT NULL,
    descricao_atividade VARCHAR(255) NOT NULL,
    natureza VARCHAR(20) NOT NULL CHECK (natureza IN ('individual', 'equipe')),
    periodicidade VARCHAR(20) NOT NULL CHECK (periodicidade IN ('semanal', 'mensal')),
    quantidade_referencia INTEGER,
    is_total_resumo INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS vinculo_metas (
    id VARCHAR(100) PRIMARY KEY,
    competencia_id VARCHAR(20) NOT NULL REFERENCES competencias(id) ON DELETE CASCADE,
    vinculo_id VARCHAR(100) REFERENCES vinculos_mensais(id) ON DELETE CASCADE,
    team_id VARCHAR(64) REFERENCES teams(id) ON DELETE CASCADE,
    meta_modelo_item_id VARCHAR(64) NOT NULL REFERENCES meta_modelo_itens(id),
    descricao_atividade VARCHAR(255) NOT NULL,
    periodicidade VARCHAR(20) NOT NULL,
    quantidade_referencia INTEGER,
    meta_mensal INTEGER NOT NULL,
    meta_mensal_ajustada_motivo TEXT,
    is_total_resumo INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS producoes_semanais (
    id VARCHAR(120) PRIMARY KEY,
    competencia_id VARCHAR(20) NOT NULL REFERENCES competencias(id) ON DELETE CASCADE,
    vinculo_meta_id VARCHAR(100) NOT NULL REFERENCES vinculo_metas(id) ON DELETE CASCADE,
    semana INTEGER NOT NULL CHECK (semana IN (1, 2, 3, 4)),
    quantidade INTEGER,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_by VARCHAR(150),
    semana_fechada INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uq_producao_meta_semana UNIQUE (vinculo_meta_id, semana)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(100) PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    user_id VARCHAR(64) NOT NULL,
    user_nome VARCHAR(150) NOT NULL,
    user_perfil VARCHAR(20),
    ip VARCHAR(64),
    acao VARCHAR(100) NOT NULL,
    entidade VARCHAR(100) NOT NULL,
    entidade_id VARCHAR(100) NOT NULL,
    valor_anterior TEXT,
    valor_novo TEXT,
    justificativa TEXT
);

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL, -- login
    cargo VARCHAR(150) NOT NULL DEFAULT 'Operador do Sistema',
    perfil VARCHAR(20) NOT NULL DEFAULT 'padrao' CHECK (perfil IN ('dev', 'padrao')),
    senha_hash VARCHAR(100) NOT NULL, -- bcrypt
    ativo SMALLINT NOT NULL DEFAULT 1,
    trocar_senha SMALLINT NOT NULL DEFAULT 0,
    tentativas_falhas INTEGER NOT NULL DEFAULT 0,
    bloqueado_ate TIMESTAMP,
    ultimo_login TIMESTAMP,
    criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    unidades_autorizadas JSONB
);

CREATE TABLE IF NOT EXISTS sessoes (
    id VARCHAR(64) PRIMARY KEY, -- sha256 do token
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    criada_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expira_em TIMESTAMP NOT NULL,
    ultimo_acesso TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip VARCHAR(64),
    user_agent VARCHAR(300),
    revogada_em TIMESTAMP
);

-- Índices otimizados para busca e relatórios
CREATE INDEX IF NOT EXISTS idx_vinculos_comp ON vinculos_mensais(competencia_id);
CREATE INDEX IF NOT EXISTS idx_producoes_vm ON producoes_semanais(vinculo_meta_id);
CREATE INDEX IF NOT EXISTS idx_metas_vinculo ON vinculo_metas(vinculo_id);
CREATE INDEX IF NOT EXISTS idx_audit_ent ON audit_logs(entidade, entidade_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_sessoes_user ON sessoes(user_id);
