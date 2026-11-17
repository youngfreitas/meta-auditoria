-- Plano de Trabalho real do Contrato nº 69/2025 (contrato original + 1º aditivo).
-- Espelho PostgreSQL das alterações feitas no SQLite (src/server/db.ts). Os dados em si
-- (metas, qualitativas, indicadores) são carregados por src/server/seeds/aplicarContratoReal.ts.

-- Contrato: campos que podem ficar "a confirmar" (valores/datas não lidos dos PDFs)
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS cnes_entidade VARCHAR(20);
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS campos_pendentes TEXT; -- JSON: lista de campos a confirmar
ALTER TABLE contracts ALTER COLUMN vigencia_inicio DROP NOT NULL;
ALTER TABLE contracts ALTER COLUMN vigencia_fim DROP NOT NULL;

-- Versões do plano (NULL em aditivo_id = plano original)
ALTER TABLE meta_modelos ADD COLUMN IF NOT EXISTS contrato_id VARCHAR(64) REFERENCES contracts(id);
ALTER TABLE meta_modelos ADD COLUMN IF NOT EXISTS aditivo_id VARCHAR(64) REFERENCES contract_aditivos(id) ON DELETE SET NULL;
ALTER TABLE meta_modelos ADD COLUMN IF NOT EXISTS fonte_documento TEXT;
ALTER TABLE meta_modelos ALTER COLUMN vigencia_inicio DROP NOT NULL;
ALTER TABLE meta_modelos ALTER COLUMN vigencia_fim DROP NOT NULL;

-- Itens: por lote, serviço do plano, carga horária de referência, unidade e texto/fonte do plano
ALTER TABLE meta_modelo_itens ADD COLUMN IF NOT EXISTS contrato_id VARCHAR(64) REFERENCES contracts(id);
ALTER TABLE meta_modelo_itens ADD COLUMN IF NOT EXISTS lote_id VARCHAR(64) REFERENCES contract_lots(id);
ALTER TABLE meta_modelo_itens ADD COLUMN IF NOT EXISTS servico VARCHAR(40);      -- APS, EMULTI, CEO, CAPS_AD, SAMU_*...
ALTER TABLE meta_modelo_itens ADD COLUMN IF NOT EXISTS carga_horaria_ref INTEGER; -- NULL = qualquer carga
ALTER TABLE meta_modelo_itens ADD COLUMN IF NOT EXISTS unidade_medida VARCHAR(60);
ALTER TABLE meta_modelo_itens ADD COLUMN IF NOT EXISTS observacao TEXT;
ALTER TABLE meta_modelo_itens ADD COLUMN IF NOT EXISTS fonte_pagina VARCHAR(120);
ALTER TABLE meta_modelo_itens DROP CONSTRAINT IF EXISTS meta_modelo_itens_natureza_check;
ALTER TABLE meta_modelo_itens ADD CONSTRAINT meta_modelo_itens_natureza_check
    CHECK (natureza IN ('individual', 'equipe', 'servico'));
ALTER TABLE meta_modelo_itens ALTER COLUMN descricao_atividade TYPE TEXT;

-- Unidade: serviço do plano de trabalho (decide quais metas o vínculo recebe)
ALTER TABLE units ADD COLUMN IF NOT EXISTS servico_plano VARCHAR(40);

CREATE TABLE IF NOT EXISTS schema_migrations (
    id VARCHAR(100) PRIMARY KEY,
    aplicada_em TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Metas qualitativas (valores em texto: "≥90%", "60 pacientes", "≥90")
CREATE TABLE IF NOT EXISTS plano_metas_qualitativas (
    id VARCHAR(100) PRIMARY KEY,
    modelo_id VARCHAR(64) NOT NULL REFERENCES meta_modelos(id) ON DELETE CASCADE,
    lote_id VARCHAR(64) REFERENCES contract_lots(id),
    grupo TEXT,
    meta TEXT NOT NULL,
    indicador TEXT,
    ano_1 VARCHAR(10),
    valor_ano_1 TEXT,
    ano_2 VARCHAR(10),
    valor_ano_2 TEXT,
    fonte_pagina VARCHAR(120),
    ordem INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_plano_qual_modelo ON plano_metas_qualitativas(modelo_id);

-- Indicadores de financiamento da APS (C1..C7, M1..M2, B1..B6 e 8.4 ACS): só descritivos
CREATE TABLE IF NOT EXISTS plano_indicadores (
    id VARCHAR(100) PRIMARY KEY,
    modelo_id VARCHAR(64) NOT NULL REFERENCES meta_modelos(id) ON DELETE CASCADE,
    codigo VARCHAR(10) NOT NULL,
    titulo TEXT NOT NULL,
    descricao TEXT,
    criterios TEXT, -- JSON array de textos
    fonte_pagina VARCHAR(120)
);
CREATE INDEX IF NOT EXISTS idx_plano_ind_modelo ON plano_indicadores(modelo_id);
