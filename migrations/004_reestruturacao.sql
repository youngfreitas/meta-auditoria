-- Reestruturação do Meta Auditoria (migrações 004–009 do SQLite, em src/server/migracoes.ts).
-- Espelho PostgreSQL: o banco em uso é o SQLite; este arquivo mantém o esquema de produção alinhado.

BEGIN;

-- 004: perfis (dev → operador, padrao → acompanhamento). Sessões dos rebaixados devem ser revogadas.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_perfil_check;
UPDATE users SET perfil = CASE perfil WHEN 'dev' THEN 'operador' ELSE 'acompanhamento' END WHERE perfil IN ('dev', 'padrao');
UPDATE sessoes SET revogada_em = CURRENT_TIMESTAMP
 WHERE revogada_em IS NULL AND user_id IN (SELECT id FROM users WHERE perfil = 'acompanhamento');
ALTER TABLE users ALTER COLUMN perfil SET DEFAULT 'acompanhamento';
ALTER TABLE users ADD CONSTRAINT users_perfil_check CHECK (perfil IN ('operador', 'auditor', 'acompanhamento'));

-- 005: semanas editáveis por competência (número variável de semanas)
CREATE TABLE IF NOT EXISTS competencia_semanas (
    id VARCHAR(40) PRIMARY KEY,
    competencia_id VARCHAR(20) NOT NULL REFERENCES competencias(id) ON DELETE CASCADE,
    numero INTEGER NOT NULL,
    data_inicio DATE NOT NULL,
    data_fim DATE NOT NULL,
    CONSTRAINT uq_competencia_semana UNIQUE (competencia_id, numero)
);
-- Semanas padrão (1–7, 8–14, 15–21, 22–fim) para as competências existentes
INSERT INTO competencia_semanas (id, competencia_id, numero, data_inicio, data_fim)
SELECT c.id || '-s' || n.numero, c.id, n.numero,
       make_date(c.ano, c.mes, n.ini),
       CASE WHEN n.numero = 4 THEN (make_date(c.ano, c.mes, 1) + INTERVAL '1 month' - INTERVAL '1 day')::date ELSE make_date(c.ano, c.mes, n.fim) END
FROM competencias c
CROSS JOIN (VALUES (1, 1, 7), (2, 8, 14), (3, 15, 21), (4, 22, 28)) AS n(numero, ini, fim)
ON CONFLICT DO NOTHING;
ALTER TABLE producoes_semanais DROP CONSTRAINT IF EXISTS producoes_semanais_semana_check;
ALTER TABLE producoes_semanais ADD CONSTRAINT producoes_semanais_semana_check CHECK (semana >= 1);

-- 006: metas fora do contrato e arquivamento (a produção nunca é apagada)
CREATE TABLE IF NOT EXISTS metas_avulsas (
    id VARCHAR(64) PRIMARY KEY,
    contrato_id VARCHAR(64) NOT NULL REFERENCES contracts(id),
    lote_id VARCHAR(64) NOT NULL REFERENCES contract_lots(id),
    cargo_id VARCHAR(64) NOT NULL REFERENCES cargos(id),
    codigo VARCHAR(60),
    descricao TEXT NOT NULL,
    periodicidade VARCHAR(20) NOT NULL CHECK (periodicidade IN ('semanal', 'mensal')),
    quantidade_referencia INTEGER,
    ativa SMALLINT NOT NULL DEFAULT 1,
    criado_por VARCHAR(150),
    criado_em TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE vinculo_metas ALTER COLUMN meta_modelo_item_id DROP NOT NULL;
ALTER TABLE vinculo_metas ADD COLUMN IF NOT EXISTS meta_avulsa_id VARCHAR(64) REFERENCES metas_avulsas(id);
ALTER TABLE vinculo_metas ADD COLUMN IF NOT EXISTS arquivada_em TIMESTAMP WITH TIME ZONE;
ALTER TABLE vinculo_metas ADD COLUMN IF NOT EXISTS arquivada_motivo VARCHAR(40);
ALTER TABLE vinculo_metas ADD CONSTRAINT vinculo_metas_uma_origem CHECK ((meta_modelo_item_id IS NULL) <> (meta_avulsa_id IS NULL));

-- 007: ligação cargo ↔ meta do plano de trabalho
CREATE TABLE IF NOT EXISTS cargo_metas (
    cargo_id VARCHAR(64) NOT NULL REFERENCES cargos(id) ON DELETE CASCADE,
    meta_modelo_item_id VARCHAR(64) NOT NULL REFERENCES meta_modelo_itens(id) ON DELETE CASCADE,
    PRIMARY KEY (cargo_id, meta_modelo_item_id)
);
INSERT INTO cargo_metas (cargo_id, meta_modelo_item_id)
SELECT cargo_id, id FROM meta_modelo_itens WHERE cargo_id IS NOT NULL AND natureza <> 'equipe'
ON CONFLICT DO NOTHING;

-- 008: remoção das equipes. Itens de natureza "equipe" viram individuais, ligados aos cargos do serviço.
INSERT INTO cargo_metas (cargo_id, meta_modelo_item_id)
SELECT DISTINCT o.cargo_id, e.id
FROM meta_modelo_itens e
JOIN meta_modelo_itens o ON o.modelo_id = e.modelo_id AND o.servico = e.servico AND o.cargo_id IS NOT NULL AND o.natureza <> 'equipe'
WHERE e.natureza = 'equipe' AND e.servico IS NOT NULL
ON CONFLICT DO NOTHING;
UPDATE meta_modelo_itens SET natureza = 'individual', tipo_equipe = NULL WHERE natureza = 'equipe';
-- Metas de equipe existentes ficam arquivadas (produção preservada); team_id passa a ser só histórico (sem FK).
ALTER TABLE vinculo_metas DROP CONSTRAINT IF EXISTS vinculo_metas_team_id_fkey;
UPDATE vinculo_metas SET arquivada_em = CURRENT_TIMESTAMP, arquivada_motivo = 'equipe_removida'
 WHERE team_id IS NOT NULL AND arquivada_em IS NULL;
-- Cópias individuais nas competências não encerradas, para os vínculos dos cargos ligados
INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, meta_modelo_item_id, descricao_atividade, periodicidade,
                           quantidade_referencia, meta_mensal, is_total_resumo, ordem)
SELECT 'vm-' || v.id || '-' || m.meta_modelo_item_id, m.competencia_id, v.id, m.meta_modelo_item_id, m.descricao_atividade, m.periodicidade,
       m.quantidade_referencia, CASE m.periodicidade WHEN 'semanal' THEN COALESCE(m.quantidade_referencia, 0) * 4 ELSE COALESCE(m.quantidade_referencia, 0) END,
       m.is_total_resumo, m.ordem
FROM vinculo_metas m
JOIN competencias c ON c.id = m.competencia_id AND c.estado <> 'encerrada'
JOIN cargo_metas cm ON cm.meta_modelo_item_id = m.meta_modelo_item_id
JOIN vinculos_mensais v ON v.competencia_id = m.competencia_id AND v.cargo_id = cm.cargo_id
WHERE m.arquivada_motivo = 'equipe_removida'
ON CONFLICT DO NOTHING;
ALTER TABLE vinculos_mensais DROP COLUMN IF EXISTS team_id;
DROP TABLE IF EXISTS teams CASCADE;

-- 009: ordem do vínculo dentro de (competência, unidade, cargo)
ALTER TABLE vinculos_mensais ADD COLUMN IF NOT EXISTS ordem INTEGER NOT NULL DEFAULT 0;
UPDATE vinculos_mensais v SET ordem = r.rn
FROM (SELECT vm.id, ROW_NUMBER() OVER (PARTITION BY vm.competencia_id, vm.unit_id, vm.cargo_id ORDER BY lower(p.nome_completo), vm.id) AS rn
      FROM vinculos_mensais vm JOIN professionals p ON p.id = vm.professional_id) r
WHERE r.id = v.id;

COMMIT;
