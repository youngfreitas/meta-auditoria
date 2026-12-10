-- =====================================================================================================
-- Produção por profissional, segundo o "Mapa de relatórios do PEC" (PASSO_A_PASSO_RELATORIOS_PEC.html).
-- Para cada profissional e unidade sai cada item do mapa, com o valor que se obtém abrindo o relatório
-- indicado e fazendo as somas e subtrações indicadas.
--
-- Banco: e-SUS APS PEC 5.5 ou 5.6 (PostgreSQL 9.6 a 16). Lê só o Data Warehouse do PEC (tb_fat_* e tb_dim_*).
-- Uso: SOMENTE LEITURA. Antes de rodar:
--     SET default_transaction_read_only = on;
--     SET statement_timeout = '10min';
--
-- O que muda a cada mês: só a data em "params" (primeiro dia do mês).
-- Saída: uma linha por profissional + unidade + item do mapa, com a produção de cada semana, o total do mês
-- e a coluna "detalhe", que mostra a conta feita (cada parcela do item e seu valor no mês).
-- Semanas: S1 = dias 1 a 7, S2 = 8 a 14, S3 = 15 a 21, S4 = dia 22 ao fim do mês. Semana que ainda não
-- começou sai em branco.
--
-- Itens do mapa (aba → item: relatório; conta)
--   ACS          Visitas domiciliares e territoriais: Rel. de visita domiciliar e territorial; todos os registros
--                Reunião de equipe: Rel. de atividade coletiva; Reunião de equipe + Reunião com outras equipes
--                                   de saúde + Reunião intersetorial / Conselho local de saúde / Controle social
--                Grupo educativo:   Rel. de atividade coletiva; Educação em saúde + Atendimento em grupo +
--                                   Avaliação/procedimento + Mobilização social
--   Médicos      Consulta agendada: Rel. de atendimento individual; Consulta agendada + Consulta agendada
--                                   programada + CID-10 Z76.0 + CID-10 Z01
--                Consulta de demanda espontânea: Consulta no dia + Escuta inicial + Urgência − CID-10 Z76.0
--                                   − CID-10 Z01
--                Visita domiciliar: Rel. de atendimento individual (local de atendimento: domicílio)
--                Reunião de equipe e Grupo educativo: como no ACS
--   eMulti       Atendimento compartilhado e individual: Resumo de produção (nominal); atendimentos individuais e
--                                   compartilhados + Educação em saúde + Atendimento em grupo
--                Reunião de equipe: Reunião de equipe + Reunião com outras equipes de saúde
--                Ação intersetorial: Reunião intersetorial / Conselho local de saúde / Controle social
--   Enfermeiros  Consulta de demanda espontânea: Consulta no dia + Escuta inicial + Urgência − CIAP A98
--                Consulta agendada: Consulta agendada + Consulta agendada programada + CIAP A98
--                Procedimentos de enfermagem: Rel. de procedimentos individualizados; tudo, exceto os que têm
--                                   "Atendimento" ou "Consulta" no nome
--   Técnicos     Atividade coletiva: Resumo de produção
--                Vacinação: Resumo de produção
--                Atribuição da função / Produção técnica: todos os procedimentos (Rel. de procedimentos
--                                   individualizados) + Vacinação
--                Visita domiciliar: Rel. de procedimentos individualizados (procedimentos de visita domiciliar)
--   Dentistas    Visita domiciliar, Consulta agendada, Consulta de demanda espontânea: Rel. de atendimento
--                                   odontológico individual
--                Procedimentos: mesmo relatório; soma de todos os procedimentos − os que têm "consulta" ou
--                                   "atendimento" na descrição
--                Reunião de equipe e Grupo educativo: como no ACS
--
-- Não sai nenhum dado de paciente (nome, CPF, CNS ou data de nascimento): só contagens.
-- =====================================================================================================
WITH params AS (
    SELECT DATE '2026-11-01' AS inicio,          -- <<< ALTERE: primeiro dia do mês
           -- Atividade coletiva: true = conta para o responsável e para os profissionais participantes da ficha;
           --                     false = só para o profissional responsável pela ficha.
           true AS incluir_participantes
),
unidades_filtro AS (
    -- Opcional: CNES (7 dígitos) das unidades desejadas. Vazio = todas as unidades.
    SELECT unnest(ARRAY[]::text[]) AS cnes
),
periodo AS (
    SELECT inicio, incluir_participantes,
           to_char(inicio, 'YYYYMMDD')::bigint                                              AS ini,
           to_char((inicio + INTERVAL '1 month' - INTERVAL '1 day')::date, 'YYYYMMDD')::bigint AS fim
    FROM params
),

-- ---------------------------------------------------------------------------------------------------
-- Abas do mapa: categoria do profissional pelo CBO (ajuste a lista se necessário)
-- ---------------------------------------------------------------------------------------------------
cbo AS (
    SELECT co_seq_dim_cbo AS id, nu_cbo,
           CASE
               WHEN nu_cbo IN ('515105', '322255')                                   THEN 'ACS'    -- ACS e técnico em ACS
               WHEN nu_cbo LIKE '2251%' OR nu_cbo LIKE '2252%' OR nu_cbo LIKE '2253%' THEN 'MED'    -- médicos
               WHEN nu_cbo LIKE '2235%'                                              THEN 'ENF'    -- enfermeiros
               WHEN nu_cbo LIKE '3222%'                                              THEN 'TEC'    -- técnicos/auxiliares de enfermagem
               WHEN nu_cbo LIKE '2232%'                                              THEN 'DENT'   -- cirurgiões-dentistas
               WHEN nu_cbo LIKE '2516%' OR nu_cbo LIKE '2236%' OR nu_cbo LIKE '2238%' -- assist. social, fisioterapeuta, fono,
                 OR nu_cbo LIKE '2237%' OR nu_cbo LIKE '2515%' OR nu_cbo LIKE '2234%' -- nutricionista, psicólogo, farmacêutico,
                 OR nu_cbo LIKE '2239%' OR nu_cbo LIKE '2241%'                       THEN 'EMULTI' -- terapeuta ocupacional, educação física
           END AS cat
    FROM tb_dim_cbo
),
aba (cat, ordem_aba, nome_aba) AS (
    VALUES ('ACS', 1, 'ACS'::text), ('MED', 2, 'Médicos'), ('EMULTI', 3, 'eMulti'),
           ('ENF', 4, 'Enfermeiros'), ('TEC', 5, 'Técnicos de enfermagem'), ('DENT', 6, 'Dentistas')
),
-- Itens de cada aba, na ordem do mapa, com o relatório a abrir
item (cat, ordem, item, relatorio) AS (
    VALUES ('ACS', 1, 'Visitas domiciliares e territoriais'::text, 'Relatório de visita domiciliar e territorial'::text),
           ('ACS', 2, 'Reunião de equipe', 'Relatório de atividade coletiva'),
           ('ACS', 3, 'Grupo educativo', 'Relatório de atividade coletiva'),
           ('MED', 1, 'Consulta agendada', 'Relatório de atendimento individual'),
           ('MED', 2, 'Consulta de demanda espontânea', 'Relatório de atendimento individual'),
           ('MED', 3, 'Visita domiciliar', 'Relatório de atendimento individual'),
           ('MED', 4, 'Reunião de equipe', 'Relatório de atividade coletiva'),
           ('MED', 5, 'Grupo educativo', 'Relatório de atividade coletiva'),
           ('EMULTI', 1, 'Atendimento compartilhado e individual', 'Resumo de produção'),
           ('EMULTI', 2, 'Reunião de equipe', 'Relatório de atividade coletiva'),
           ('EMULTI', 3, 'Ação intersetorial', 'Relatório de atividade coletiva'),
           ('ENF', 1, 'Consulta de demanda espontânea', 'Relatório de atendimento individual'),
           ('ENF', 2, 'Consulta agendada', 'Relatório de atendimento individual'),
           ('ENF', 3, 'Procedimentos de enfermagem', 'Relatório de procedimentos individualizados'),
           ('TEC', 1, 'Atividade coletiva', 'Resumo de produção'),
           ('TEC', 2, 'Vacinação', 'Resumo de produção'),
           ('TEC', 3, 'Atribuição da função / Produção técnica', 'Relatório de procedimentos individualizados'),
           ('TEC', 4, 'Visita domiciliar', 'Relatório de procedimentos individualizados'),
           ('DENT', 1, 'Visita domiciliar', 'Relatório de atendimento odontológico individual'),
           ('DENT', 2, 'Consulta agendada', 'Relatório de atendimento odontológico individual'),
           ('DENT', 3, 'Consulta de demanda espontânea', 'Relatório de atendimento odontológico individual'),
           ('DENT', 4, 'Procedimentos', 'Relatório de atendimento odontológico individual'),
           ('DENT', 5, 'Reunião de equipe', 'Relatório de atividade coletiva'),
           ('DENT', 6, 'Grupo educativo', 'Relatório de atividade coletiva')
),

-- ---------------------------------------------------------------------------------------------------
-- Dimensões lidas pela descrição (os ids mudam entre instalações)
-- ---------------------------------------------------------------------------------------------------
tipo_atd AS (                           -- os 5 tipos de atendimento do mapa
    SELECT id, comp,
           CASE WHEN comp IN ('Consulta agendada', 'Consulta agendada programada') THEN 'Consulta agendada'
                WHEN comp IS NOT NULL                                              THEN 'Consulta de demanda espontânea' END AS item
    FROM (
        SELECT co_seq_dim_tipo_atendimento AS id,
               CASE WHEN lower(ds_tipo_atendimento) ~ '(programad|cuidado continuado)' THEN 'Consulta agendada programada'
                    WHEN lower(ds_tipo_atendimento) ~ 'agendad'                        THEN 'Consulta agendada'
                    WHEN lower(ds_tipo_atendimento) ~ 'no dia'                         THEN 'Consulta no dia'
                    WHEN lower(ds_tipo_atendimento) ~ '(escuta|orienta)'               THEN 'Escuta inicial'
                    WHEN lower(ds_tipo_atendimento) ~ 'urg'                            THEN 'Urgência'
               END AS comp
        FROM tb_dim_tipo_atendimento
    ) t
),
local_domicilio AS (
    SELECT co_seq_dim_local_atendimento AS id FROM tb_dim_local_atendimento
    WHERE lower(ds_local_atendimento) LIKE '%domic%'
),
tipo_ativ AS (                          -- tipos da atividade coletiva, com os nomes usados no mapa
    SELECT co_seq_dim_tipo_atividade AS id, ltrim(nu_identificador, '0') AS cod,
           CASE ltrim(nu_identificador, '0')
               WHEN '1' THEN 'Reunião de equipe'
               WHEN '2' THEN 'Reunião com outras equipes de saúde'
               WHEN '3' THEN 'Reunião intersetorial / Conselho local de saúde / Controle social'
               WHEN '4' THEN 'Educação em saúde'
               WHEN '5' THEN 'Atendimento em grupo'
               WHEN '6' THEN 'Avaliação/procedimento'
               WHEN '7' THEN 'Mobilização social'
           END AS nome
    FROM tb_dim_tipo_atividade
),
proc AS (
    SELECT co_seq_dim_procedimento AS id,
           lower(ds_proced) ~ '(consulta|atendimento)' AS consulta_ou_atendimento,
           lower(ds_proced) ~ 'visita'                AS visita
    FROM tb_dim_procedimento
),

-- ---------------------------------------------------------------------------------------------------
-- Relatório de atendimento individual (médicos e enfermeiros)
-- ---------------------------------------------------------------------------------------------------
atd AS (
    SELECT a.co_dim_profissional_1 AS prof, a.co_dim_cbo_1 AS cbo, a.co_dim_unidade_saude_1 AS und, a.co_dim_tempo AS tempo,
           c.cat, t.item, t.comp, (d.id IS NOT NULL) AS domicilio,
           -- quantas vezes cada código aparece no atendimento (CID gravado sem ponto: Z76.0 = Z760; Z01 = Z01*)
           (SELECT count(*) FROM unnest(string_to_array(a.ds_filtro_cids, '|')) x WHERE replace(x, '.', '') = 'Z760')    AS z760,
           (SELECT count(*) FROM unnest(string_to_array(a.ds_filtro_cids, '|')) x WHERE x LIKE 'Z01%')                   AS z01,
           (SELECT count(*) FROM unnest(string_to_array(a.ds_filtro_ciaps, '|')) x WHERE x = 'A98')                      AS a98
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_1 AND c.cat IN ('MED', 'ENF')
    LEFT JOIN tipo_atd t ON t.id = a.co_dim_tipo_atendimento
    LEFT JOIN local_domicilio d ON d.id = a.co_dim_local_atendimento
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
),

-- Relatório de atividade coletiva: uma linha por ficha e por profissional (responsável e, se ligado, participantes)
ativ AS (
    SELECT ac.co_seq_fat_atividade_coletiva AS ficha, ac.co_dim_profissional AS prof, ac.co_dim_cbo AS cbo,
           ac.co_dim_unidade_saude AS und, ac.co_dim_tempo AS tempo, ac.co_dim_tipo_atividade
    FROM tb_fat_atividade_coletiva ac
    WHERE ac.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
    UNION
    SELECT ac.co_seq_fat_atividade_coletiva, pp.co_dim_profssinal_participante, pp.co_dim_cbo_participante,
           ac.co_dim_unidade_saude, ac.co_dim_tempo, ac.co_dim_tipo_atividade
    FROM tb_fat_atvdd_coletiva_propart pp
    JOIN tb_fat_atividade_coletiva ac ON ac.co_seq_fat_atividade_coletiva = pp.co_fat_atividade_coletiva
    WHERE (SELECT incluir_participantes FROM periodo)
      AND ac.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND pp.co_dim_profssinal_participante > 1
),

-- ---------------------------------------------------------------------------------------------------
-- Parcelas de cada item: (profissional, cbo, unidade, dia, item, ordem da parcela, parcela, quantidade com sinal)
-- ---------------------------------------------------------------------------------------------------
ev AS (
    -- MÉDICOS e ENFERMEIROS: Consulta agendada / demanda espontânea, pelo tipo de atendimento
    SELECT prof, cbo, und, tempo, item, CASE comp WHEN 'Consulta agendada' THEN 1 WHEN 'Consulta agendada programada' THEN 2
                                                  WHEN 'Consulta no dia' THEN 1 WHEN 'Escuta inicial' THEN 2 ELSE 3 END AS ordem_parc,
           comp AS parcela, 1::bigint AS qtd
    FROM atd WHERE item IS NOT NULL

    UNION ALL  -- MÉDICOS: + CID-10 Z76.0 e Z01 na agendada, − na demanda espontânea
    SELECT prof, cbo, und, tempo, 'Consulta agendada', 4, 'CID-10 Z76.0', z760 FROM atd WHERE cat = 'MED' AND z760 > 0
    UNION ALL
    SELECT prof, cbo, und, tempo, 'Consulta agendada', 5, 'CID-10 Z01', z01 FROM atd WHERE cat = 'MED' AND z01 > 0
    UNION ALL
    SELECT prof, cbo, und, tempo, 'Consulta de demanda espontânea', 4, 'CID-10 Z76.0', -z760 FROM atd WHERE cat = 'MED' AND z760 > 0
    UNION ALL
    SELECT prof, cbo, und, tempo, 'Consulta de demanda espontânea', 5, 'CID-10 Z01', -z01 FROM atd WHERE cat = 'MED' AND z01 > 0

    UNION ALL  -- ENFERMEIROS: + CIAP A98 na agendada, − na demanda espontânea
    SELECT prof, cbo, und, tempo, 'Consulta agendada', 4, 'CIAP A98', a98 FROM atd WHERE cat = 'ENF' AND a98 > 0
    UNION ALL
    SELECT prof, cbo, und, tempo, 'Consulta de demanda espontânea', 4, 'CIAP A98', -a98 FROM atd WHERE cat = 'ENF' AND a98 > 0

    UNION ALL  -- MÉDICOS: Visita domiciliar (atendimento individual com local domicílio)
    SELECT prof, cbo, und, tempo, 'Visita domiciliar', 1, 'Atendimento no domicílio', 1 FROM atd WHERE cat = 'MED' AND domicilio

    UNION ALL  -- eMULTI: atendimentos individuais e compartilhados (como 1º ou 2º profissional)
    SELECT a.co_dim_profissional_1, a.co_dim_cbo_1, a.co_dim_unidade_saude_1, a.co_dim_tempo,
           'Atendimento compartilhado e individual',
           CASE WHEN a.co_dim_profissional_2 > 1 THEN 2 ELSE 1 END,
           CASE WHEN a.co_dim_profissional_2 > 1 THEN 'Atendimento compartilhado' ELSE 'Atendimento individual' END, 1
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_1 AND c.cat = 'EMULTI'
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
    UNION ALL
    SELECT a.co_dim_profissional_2, a.co_dim_cbo_2, coalesce(a.co_dim_unidade_saude_2, a.co_dim_unidade_saude_1), a.co_dim_tempo,
           'Atendimento compartilhado e individual', 2, 'Atendimento compartilhado', 1
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_2 AND c.cat = 'EMULTI'
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND a.co_dim_profissional_2 > 1

    UNION ALL  -- ATIVIDADE COLETIVA, conforme a aba
    SELECT r.prof, r.cbo, r.und, r.tempo, x.item, ta.cod::int, ta.nome, 1
    FROM ativ r
    JOIN cbo c ON c.id = r.cbo
    JOIN tipo_ativ ta ON ta.id = r.co_dim_tipo_atividade AND ta.nome IS NOT NULL
    CROSS JOIN LATERAL (
        SELECT CASE
                   WHEN c.cat IN ('ACS', 'MED', 'DENT') AND ta.cod IN ('1', '2', '3')      THEN 'Reunião de equipe'
                   WHEN c.cat IN ('ACS', 'MED', 'DENT') AND ta.cod IN ('4', '5', '6', '7') THEN 'Grupo educativo'
                   WHEN c.cat = 'EMULTI' AND ta.cod IN ('1', '2')                           THEN 'Reunião de equipe'
                   WHEN c.cat = 'EMULTI' AND ta.cod = '3'                                  THEN 'Ação intersetorial'
                   WHEN c.cat = 'EMULTI' AND ta.cod IN ('4', '5')                           THEN 'Atendimento compartilhado e individual'
                   WHEN c.cat = 'TEC'                                                      THEN 'Atividade coletiva'
               END AS item
    ) x
    WHERE x.item IS NOT NULL

    UNION ALL  -- ACS: Relatório de visita domiciliar e territorial (todos os registros)
    SELECT v.co_dim_profissional, v.co_dim_cbo, v.co_dim_unidade_saude, v.co_dim_tempo,
           'Visitas domiciliares e territoriais', 1, 'Registros de visita', 1
    FROM tb_fat_visita_domiciliar v
    JOIN cbo c ON c.id = v.co_dim_cbo AND c.cat = 'ACS'
    WHERE v.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)

    UNION ALL  -- ENFERMEIROS e TÉCNICOS: Relatório de procedimentos individualizados
    SELECT p.co_dim_profissional, p.co_dim_cbo, p.co_dim_unidade_saude, p.co_dim_tempo, x.item, x.ordem_parc, x.parcela, x.qtd
    FROM tb_fat_proced_atend_proced p
    JOIN cbo c ON c.id = p.co_dim_cbo AND c.cat IN ('ENF', 'TEC')
    LEFT JOIN proc pr ON pr.id = p.co_dim_procedimento
    CROSS JOIN LATERAL (
        -- enfermeiro: tudo − os que têm "Atendimento" ou "Consulta" no nome
        SELECT 'Procedimentos de enfermagem'::text AS item, 1 AS ordem_parc, 'Todos os procedimentos'::text AS parcela, 1::bigint AS qtd
        WHERE c.cat = 'ENF'
        UNION ALL
        SELECT 'Procedimentos de enfermagem', 2, 'Com "Atendimento" ou "Consulta" no nome', -1
        WHERE c.cat = 'ENF' AND coalesce(pr.consulta_ou_atendimento, false)
        -- técnico: todos os procedimentos na Atribuição da função; os de visita domiciliar na Visita domiciliar
        UNION ALL
        SELECT 'Atribuição da função / Produção técnica', 1, 'Todos os procedimentos', 1
        WHERE c.cat = 'TEC'
        UNION ALL
        SELECT 'Visita domiciliar', 1, 'Procedimento de visita domiciliar', 1
        WHERE c.cat = 'TEC' AND coalesce(pr.visita, false)
    ) x
    WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND p.co_dim_procedimento > 1

    UNION ALL  -- TÉCNICOS: Vacinação (Resumo de produção), que também soma na Atribuição da função
    SELECT v.co_dim_profissional, v.co_dim_cbo, v.co_dim_unidade_saude, v.co_dim_tempo, x.item, x.ordem_parc, 'Vacinação', 1
    FROM tb_fat_vacinacao_vacina v
    JOIN cbo c ON c.id = v.co_dim_cbo AND c.cat = 'TEC'
    CROSS JOIN (VALUES ('Vacinação'::text, 1), ('Atribuição da função / Produção técnica', 2)) x (item, ordem_parc)
    WHERE v.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND coalesce(v.st_registro_anterior, 0) = 0          -- dose aplicada (transcrição de caderneta não é produção)

    UNION ALL  -- DENTISTAS: Relatório de atendimento odontológico individual (local e tipo de atendimento)
    SELECT o.co_dim_profissional_1, o.co_dim_cbo_1, o.co_dim_unidade_saude_1, o.co_dim_tempo, x.item, x.ordem_parc, x.parcela, 1
    FROM tb_fat_atendimento_odonto o
    JOIN cbo c ON c.id = o.co_dim_cbo_1 AND c.cat = 'DENT'
    LEFT JOIN tipo_atd t ON t.id = o.co_dim_tipo_atendimento
    LEFT JOIN local_domicilio d ON d.id = o.co_dim_local_atendimento
    CROSS JOIN LATERAL (
        SELECT 'Visita domiciliar'::text AS item, 1 AS ordem_parc, 'Atendimento no domicílio'::text AS parcela WHERE d.id IS NOT NULL
        UNION ALL
        SELECT t.item, CASE t.comp WHEN 'Consulta agendada' THEN 1 WHEN 'Consulta agendada programada' THEN 2
                                   WHEN 'Consulta no dia' THEN 1 WHEN 'Escuta inicial' THEN 2 ELSE 3 END, t.comp
        WHERE t.item IS NOT NULL
    ) x
    WHERE o.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)

    UNION ALL  -- DENTISTAS: Procedimentos = soma de todos − os que têm "consulta" ou "atendimento" na descrição
    SELECT p.co_dim_profissional_1, p.co_dim_cbo_1, p.co_dim_unidade_saude_1, p.co_dim_tempo, 'Procedimentos', x.ordem_parc, x.parcela,
           x.sinal * coalesce(p.qt_procedimentos, 1)
    FROM tb_fat_atend_odonto_proced p
    JOIN cbo c ON c.id = p.co_dim_cbo_1 AND c.cat = 'DENT'
    LEFT JOIN proc pr ON pr.id = p.co_dim_procedimento
    CROSS JOIN LATERAL (
        SELECT 1 AS ordem_parc, 'Todos os procedimentos'::text AS parcela, 1 AS sinal
        UNION ALL
        SELECT 2, 'Com "consulta" ou "atendimento" na descrição', -1 WHERE coalesce(pr.consulta_ou_atendimento, false)
    ) x
    WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND p.co_dim_procedimento > 1
),

-- ---------------------------------------------------------------------------------------------------
-- Profissional (pelo nome), unidade, semana
-- ---------------------------------------------------------------------------------------------------
ev_nomeado AS (
    SELECT upper(trim(p.no_profissional)) AS profissional, u.nu_cnes AS cnes, trim(u.no_unidade_saude) AS unidade,
           c.nu_cbo AS cbo, c.cat, e.item, e.ordem_parc, e.parcela, e.qtd,
           least((e.tempo % 100 - 1) / 7 + 1, 4) AS semana            -- dia do mês → semana 1..4
    FROM ev e
    JOIN tb_dim_profissional p  ON p.co_seq_dim_profissional = e.prof
    JOIN tb_dim_unidade_saude u ON u.co_seq_dim_unidade_saude = e.und
    JOIN cbo c                  ON c.id = e.cbo
    WHERE e.prof > 1 AND e.und > 1 AND p.no_profissional IS NOT NULL
      AND (NOT EXISTS (SELECT 1 FROM unidades_filtro) OR u.nu_cnes IN (SELECT cnes FROM unidades_filtro))
),
soma AS (
    SELECT profissional, cnes, unidade, cbo, item,
           sum(qtd) FILTER (WHERE semana = 1) AS s1, sum(qtd) FILTER (WHERE semana = 2) AS s2,
           sum(qtd) FILTER (WHERE semana = 3) AS s3, sum(qtd) FILTER (WHERE semana = 4) AS s4
    FROM ev_nomeado
    GROUP BY profissional, cnes, unidade, cbo, item
),
-- A conta do mês, parcela por parcela (ex.: "Consulta agendada 40 + Consulta agendada programada 12 + CID-10 Z01 3")
detalhe AS (
    SELECT profissional, cnes, cbo, item,
           string_agg(CASE WHEN total < 0 THEN '− ' ELSE '+ ' END || parcela || ' ' || abs(total), ' ' ORDER BY ordem_parc, parcela) AS conta
    FROM (
        SELECT profissional, cnes, cbo, item, ordem_parc, parcela, sum(qtd) AS total
        FROM ev_nomeado
        GROUP BY profissional, cnes, cbo, item, ordem_parc, parcela
    ) d
    GROUP BY profissional, cnes, cbo, item
),
-- Todo profissional com algum registro na unidade recebe todos os itens da sua aba (sem registro = 0)
pessoas AS (
    SELECT DISTINCT profissional, cnes, unidade, cbo, cat FROM ev_nomeado
)

SELECT to_char(pr.inicio, 'YYYY-MM')                                   AS competencia,
       a.nome_aba                                                      AS categoria,
       pe.cnes                                                         AS cnes,
       pe.unidade                                                      AS unidade,
       pe.cbo                                                          AS cbo,
       pe.profissional                                                 AS profissional,
       i.item                                                          AS item,
       i.relatorio                                                     AS relatorio,
       CASE WHEN pr.inicio + 0  >= CURRENT_DATE THEN NULL ELSE coalesce(s.s1, 0) END AS semana_1,
       CASE WHEN pr.inicio + 7  >= CURRENT_DATE THEN NULL ELSE coalesce(s.s2, 0) END AS semana_2,
       CASE WHEN pr.inicio + 14 >= CURRENT_DATE THEN NULL ELSE coalesce(s.s3, 0) END AS semana_3,
       CASE WHEN pr.inicio + 21 >= CURRENT_DATE THEN NULL ELSE coalesce(s.s4, 0) END AS semana_4,
       coalesce(s.s1, 0) + coalesce(s.s2, 0) + coalesce(s.s3, 0) + coalesce(s.s4, 0) AS total_mes,
       coalesce(ltrim(d.conta, '+ '), 'sem registro')                  AS detalhe
FROM pessoas pe
JOIN aba a  ON a.cat = pe.cat
JOIN item i ON i.cat = pe.cat
CROSS JOIN periodo pr
LEFT JOIN soma s
       ON s.profissional = pe.profissional AND s.cnes IS NOT DISTINCT FROM pe.cnes AND s.cbo = pe.cbo AND s.item = i.item
LEFT JOIN detalhe d
       ON d.profissional = pe.profissional AND d.cnes IS NOT DISTINCT FROM pe.cnes AND d.cbo = pe.cbo AND d.item = i.item
ORDER BY pe.unidade, pe.profissional, a.ordem_aba, pe.cbo, i.ordem;
