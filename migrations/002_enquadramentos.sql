-- Enquadramento contratual do profissional (contrato/convênio e instrumentos), com período.

CREATE TABLE IF NOT EXISTS profissional_enquadramentos (
    id VARCHAR(64) PRIMARY KEY,
    professional_id VARCHAR(64) NOT NULL REFERENCES professionals(id) ON DELETE CASCADE,
    contract_id VARCHAR(64) NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
    termo_referencia_id VARCHAR(64) REFERENCES contract_termo_referencia(id) ON DELETE SET NULL,
    aditivo_id VARCHAR(64) REFERENCES contract_aditivos(id) ON DELETE SET NULL,
    apostilamento_id VARCHAR(64) REFERENCES contract_apostilamentos(id) ON DELETE SET NULL,
    plano_trabalho_ref TEXT,
    data_inicio DATE,
    data_fim DATE,
    observacao TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CHECK (data_fim IS NULL OR data_inicio IS NULL OR data_fim >= data_inicio)
);

CREATE INDEX IF NOT EXISTS idx_enq_prof ON profissional_enquadramentos(professional_id);
CREATE INDEX IF NOT EXISTS idx_enq_contrato ON profissional_enquadramentos(contract_id);
