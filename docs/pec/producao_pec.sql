-- =====================================================================================================
-- Produção mensal por profissional, unidade e atividade, para importar no sistema Meta Auditoria
-- (Contrato 69/2025, Lote I: ESF, Saúde Bucal e eMulti).
--
-- Banco: e-SUS APS PEC 5.5 ou 5.6 (PostgreSQL 9.6 a 16). Lê só o Data Warehouse do PEC (tb_fat_* e tb_dim_*).
-- Uso: SOMENTE LEITURA. Antes de rodar:
--     SET default_transaction_read_only = on;
--     SET statement_timeout = '10min';
--
-- O que muda a cada mês: só a data em "params" (primeiro dia do mês da competência).
-- Saída: uma linha por profissional + unidade + atividade, com a produção de cada semana do mês.
-- Exportar em CSV, UTF-8, separador ";" e com cabeçalho (ver LEIA-ME.md nesta pasta).
--
-- Semanas: as mesmas do sistema (S1 = dias 1 a 7, S2 = 8 a 14, S3 = 15 a 21, S4 = dia 22 ao fim do mês).
-- Semana que ainda não começou sai em branco (o sistema entende "não informado" e não "zero").
--
-- Não sai nenhum dado de paciente (nome, CPF, CNS ou data de nascimento): só contagens.
-- =====================================================================================================
WITH params AS (
    SELECT DATE '2026-11-01' AS inicio                       -- <<< ALTERE: primeiro dia da competência
),
unidades_filtro AS (
    -- CNES (7 dígitos) das 21 UBS do Lote I (as equipes eMulti atendem nelas). Lista vazia = todas as unidades.
    -- Conferidos no teste de Novembro/2026: nomes iguais aos do sistema.
    SELECT unnest(ARRAY['2069911', '2069954', '2069962', '2069970', '2069997', '2070014', '2070022',
                        '2070030', '2070049', '2070057', '2070065', '2702568', '2702584', '2702819',
                        '4050754', '6825478', '6825494', '6825508', '6825516', '6825532', '6825540']::text[]) AS cnes
),
periodo AS (
    SELECT inicio,
           to_char(inicio, 'YYYYMMDD')::bigint                                              AS ini,
           to_char((inicio + INTERVAL '1 month' - INTERVAL '1 day')::date, 'YYYYMMDD')::bigint AS fim
    FROM params
),

-- ---------------------------------------------------------------------------------------------------
-- Categoria do profissional, pelo CBO. Define quais atividades ele tem no plano de trabalho.
-- ---------------------------------------------------------------------------------------------------
cbo AS (
    SELECT co_seq_dim_cbo AS id, nu_cbo,
           CASE
               WHEN nu_cbo IN ('515105', '322255')                                   THEN 'ACS'    -- ACS e técnico em ACS (antes de 3222%)
               WHEN nu_cbo LIKE '2251%' OR nu_cbo LIKE '2252%' OR nu_cbo LIKE '2253%' THEN 'MED'    -- médicos
               WHEN nu_cbo LIKE '2235%'                                              THEN 'ENF'    -- enfermeiros
               WHEN nu_cbo LIKE '3222%'                                              THEN 'TEC'    -- técnicos/aux. de enfermagem
               -- 515140 (agente de combate às endemias) fica de fora: não tem meta no sistema
               WHEN nu_cbo LIKE '2232%'                                              THEN 'DENT'   -- cirurgiões-dentistas
               WHEN nu_cbo LIKE '3224%'                                              THEN 'ASB'    -- auxiliar/técnico de saúde bucal
               WHEN nu_cbo LIKE '2516%' OR nu_cbo LIKE '2236%' OR nu_cbo LIKE '2238%'
                 OR nu_cbo LIKE '2237%' OR nu_cbo LIKE '2515%'                       THEN 'EMULTI' -- assist. social, fisio, fono, nutri, psicólogo
           END AS cat
    FROM tb_dim_cbo
),
-- Atividades do sistema em cada categoria (nomes iguais aos das metas do plano de trabalho).
grade (cat, ordem, atividade) AS (
    VALUES ('MED', 1, 'Consultas agendadas'::text), ('MED', 2, 'Consulta demanda espontânea'), ('MED', 3, 'Grupo educativo'),
           ('MED', 4, 'Reunião de equipe'), ('MED', 5, 'Visita domiciliar'),
           ('ENF', 1, 'Consultas agendadas'), ('ENF', 2, 'Consulta demanda espontânea'), ('ENF', 3, 'Grupo educativo'),
           ('ENF', 4, 'Reunião de equipe'), ('ENF', 5, 'Procedimento de enfermagem'), ('ENF', 6, 'Visita domiciliar'),
           ('TEC', 1, 'Atribuição da função'), ('TEC', 2, 'Grupo educativo'), ('TEC', 3, 'Reunião de equipe'), ('TEC', 4, 'Visita domiciliar'),
           ('ACS', 1, 'Visita domiciliar'), ('ACS', 2, 'Grupo educativo'), ('ACS', 3, 'Reunião de equipe'),
           ('DENT', 1, 'Consultas agendadas'), ('DENT', 2, 'Consultas de urgência'), ('DENT', 3, 'Procedimentos'),
           ('DENT', 4, 'Grupo educativo'), ('DENT', 5, 'Reunião de equipe'), ('DENT', 6, 'Visita domiciliar'),
           ('ASB', 1, 'Auxílio em consultas agendadas'), ('ASB', 2, 'Auxílio em consultas de urgência'), ('ASB', 3, 'Procedimentos'),
           ('ASB', 4, 'Grupo educativo'), ('ASB', 5, 'Reunião de equipe'), ('ASB', 6, 'Visita domiciliar'),
           -- eMulti: o sistema soma estas linhas (de todas as UBS) nas metas "Atuação eMulti" e "Reunião por equipe".
           ('EMULTI', 1, 'Atendimento individual'), ('EMULTI', 2, 'Atendimento compartilhado'),
           ('EMULTI', 3, 'Educação em saúde + atendimento em grupo (eMulti)'), ('EMULTI', 4, 'Ação intersetorial'),
           ('EMULTI', 5, 'Reunião por equipe (mensal)')
),

-- ---------------------------------------------------------------------------------------------------
-- Classificações lidas pela descrição da dimensão (os ids mudam entre instalações; armadilha 7).
-- ---------------------------------------------------------------------------------------------------
tipo_atd AS (
    SELECT co_seq_dim_tipo_atendimento AS id,
           CASE WHEN lower(ds_tipo_atendimento) ~ '(agendad|cuidado continuado)'        THEN 'AGENDADA'
                WHEN lower(ds_tipo_atendimento) ~ '(espont|escuta|orienta|no dia|urg)' THEN 'ESPONTANEA' END AS classe
    FROM tb_dim_tipo_atendimento
),
local_domicilio AS (
    SELECT co_seq_dim_local_atendimento AS id FROM tb_dim_local_atendimento
    WHERE lower(ds_local_atendimento) LIKE '%domic%'
),
tipo_ativ AS (                         -- Ficha de Atividade Coletiva: 01 reunião de equipe, 02 reunião com outras
    SELECT co_seq_dim_tipo_atividade AS id, -- equipes, 03 reunião intersetorial, 04 educação em saúde, 05 atendimento
           ltrim(nu_identificador, '0') AS cod -- em grupo, 06 avaliação/procedimento coletivo, 07 mobilização social
    FROM tb_dim_tipo_atividade
),
proc_consulta AS (                     -- códigos de consulta (0301010...) não contam como "procedimento"
    SELECT co_seq_dim_procedimento AS id FROM tb_dim_procedimento WHERE co_proced LIKE '030101%'
),
visita_realizada AS (
    SELECT co_seq_dim_desfecho_visita AS id FROM tb_dim_desfecho_visita
    WHERE lower(ds_desfecho_visita) ~ 'realizad'
),

-- ---------------------------------------------------------------------------------------------------
-- Eventos de produção: (profissional, cbo, unidade, dia, atividade, quantidade)
-- ---------------------------------------------------------------------------------------------------
ev AS (
    -- 1) Atendimento individual (Ficha de Atendimento Individual / SOAP), profissional principal
    SELECT a.co_dim_profissional_1 AS prof, a.co_dim_cbo_1 AS cbo, a.co_dim_unidade_saude_1 AS und, a.co_dim_tempo AS tempo,
           CASE WHEN c.cat IN ('MED', 'ENF') AND d.id IS NOT NULL      THEN 'Visita domiciliar'
                WHEN c.cat IN ('MED', 'ENF') AND t.classe = 'AGENDADA'   THEN 'Consultas agendadas'
                WHEN c.cat IN ('MED', 'ENF') AND t.classe = 'ESPONTANEA' THEN 'Consulta demanda espontânea'
                WHEN c.cat IN ('TEC', 'ACS', 'DENT', 'ASB') AND d.id IS NOT NULL THEN 'Visita domiciliar'
                WHEN c.cat = 'EMULTI' AND a.co_dim_profissional_2 > 1    THEN 'Atendimento compartilhado'  -- id 1 = não informado
                WHEN c.cat = 'EMULTI'                                    THEN 'Atendimento individual'
           END AS atividade, 1 AS qtd
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_1
    LEFT JOIN tipo_atd t ON t.id = a.co_dim_tipo_atendimento
    LEFT JOIN local_domicilio d ON d.id = a.co_dim_local_atendimento
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)

    UNION ALL
    -- 2) Atendimento individual em que o profissional da eMulti é o 2º profissional (atendimento compartilhado)
    SELECT a.co_dim_profissional_2, a.co_dim_cbo_2, coalesce(a.co_dim_unidade_saude_2, a.co_dim_unidade_saude_1), a.co_dim_tempo,
           'Atendimento compartilhado', 1
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_2 AND c.cat = 'EMULTI'
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND a.co_dim_profissional_2 > 1

    UNION ALL
    -- 3) Procedimentos registrados dentro do atendimento individual do enfermeiro (sem os códigos de consulta)
    SELECT p.co_dim_profissional_1, p.co_dim_cbo_1, p.co_dim_unidade_saude_1, p.co_dim_tempo, 'Procedimento de enfermagem', 1
    FROM tb_fat_atd_ind_procedimentos p
    JOIN cbo c ON c.id = p.co_dim_cbo_1 AND c.cat = 'ENF'
    WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND p.co_dim_procedimento_avaliado > 1
      AND p.co_dim_procedimento_avaliado NOT IN (SELECT id FROM proc_consulta)

    UNION ALL
    -- 4) Ficha de Procedimentos (uma linha por procedimento)
    SELECT p.co_dim_profissional, p.co_dim_cbo, p.co_dim_unidade_saude, p.co_dim_tempo,
           CASE WHEN c.cat = 'TEC'                                             THEN 'Atribuição da função'
                WHEN c.cat = 'ENF' AND coalesce(p.st_escuta_inicial, 0) = 0    THEN 'Procedimento de enfermagem'
                WHEN c.cat IN ('DENT', 'ASB')                                  THEN 'Procedimentos'
           END, 1
    FROM tb_fat_proced_atend_proced p
    JOIN cbo c ON c.id = p.co_dim_cbo AND c.cat IN ('TEC', 'ENF', 'DENT', 'ASB')
    WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND p.co_dim_procedimento NOT IN (SELECT id FROM proc_consulta)

    UNION ALL
    -- 5) Vacinas aplicadas pelo técnico de enfermagem (sem transcrição de caderneta; armadilha 10)
    SELECT v.co_dim_profissional, v.co_dim_cbo, v.co_dim_unidade_saude, v.co_dim_tempo, 'Atribuição da função', 1
    FROM tb_fat_vacinacao_vacina v
    JOIN cbo c ON c.id = v.co_dim_cbo AND c.cat = 'TEC'
    WHERE v.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND coalesce(v.st_registro_anterior, 0) = 0

    UNION ALL
    -- 6) Atendimento odontológico: dentista (1º profissional)
    SELECT o.co_dim_profissional_1, o.co_dim_cbo_1, o.co_dim_unidade_saude_1, o.co_dim_tempo,
           CASE WHEN d.id IS NOT NULL         THEN 'Visita domiciliar'
                WHEN t.classe = 'AGENDADA'    THEN 'Consultas agendadas'
                WHEN t.classe = 'ESPONTANEA'  THEN 'Consultas de urgência' END, 1
    FROM tb_fat_atendimento_odonto o
    JOIN cbo c ON c.id = o.co_dim_cbo_1 AND c.cat = 'DENT'
    LEFT JOIN tipo_atd t ON t.id = o.co_dim_tipo_atendimento
    LEFT JOIN local_domicilio d ON d.id = o.co_dim_local_atendimento
    WHERE o.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)

    UNION ALL
    -- 7) Atendimento odontológico: auxiliar/técnico de saúde bucal (2º profissional)
    SELECT o.co_dim_profissional_2, o.co_dim_cbo_2, coalesce(o.co_dim_unidade_saude_2, o.co_dim_unidade_saude_1), o.co_dim_tempo,
           CASE WHEN d.id IS NOT NULL         THEN 'Visita domiciliar'
                WHEN t.classe = 'AGENDADA'    THEN 'Auxílio em consultas agendadas'
                WHEN t.classe = 'ESPONTANEA'  THEN 'Auxílio em consultas de urgência' END, 1
    FROM tb_fat_atendimento_odonto o
    JOIN cbo c ON c.id = o.co_dim_cbo_2 AND c.cat = 'ASB'
    LEFT JOIN tipo_atd t ON t.id = o.co_dim_tipo_atendimento
    LEFT JOIN local_domicilio d ON d.id = o.co_dim_local_atendimento
    WHERE o.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND o.co_dim_profissional_2 > 1

    UNION ALL
    -- 8) Procedimentos odontológicos (somando a quantidade): dentista como 1º, ASB como 2º profissional
    SELECT x.prof, x.cbo, x.und, x.co_dim_tempo, 'Procedimentos', x.qtd
    FROM (
        SELECT p.co_dim_profissional_1 AS prof, p.co_dim_cbo_1 AS cbo, p.co_dim_unidade_saude_1 AS und, p.co_dim_tempo,
               coalesce(p.qt_procedimentos, 1) AS qtd, p.co_dim_procedimento
        FROM tb_fat_atend_odonto_proced p JOIN cbo c ON c.id = p.co_dim_cbo_1 AND c.cat = 'DENT'
        WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
        UNION ALL
        SELECT p.co_dim_profissional_2, p.co_dim_cbo_2, coalesce(p.co_dim_unidade_saude_2, p.co_dim_unidade_saude_1), p.co_dim_tempo,
               coalesce(p.qt_procedimentos, 1), p.co_dim_procedimento
        FROM tb_fat_atend_odonto_proced p JOIN cbo c ON c.id = p.co_dim_cbo_2 AND c.cat = 'ASB'
        WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
          AND p.co_dim_profissional_2 > 1
    ) x
    WHERE x.co_dim_procedimento NOT IN (SELECT id FROM proc_consulta)

    UNION ALL
    -- 9) Ficha de Visita Domiciliar: só visitas com desfecho "realizada"
    SELECT v.co_dim_profissional, v.co_dim_cbo, v.co_dim_unidade_saude, v.co_dim_tempo, 'Visita domiciliar', 1
    FROM tb_fat_visita_domiciliar v
    JOIN cbo c ON c.id = v.co_dim_cbo AND c.cat IN ('MED', 'ENF', 'TEC', 'ACS', 'DENT', 'ASB')
    WHERE v.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND v.co_dim_desfecho_visita IN (SELECT id FROM visita_realizada)

    UNION ALL
    -- 10) Ficha de Atendimento Domiciliar (AD1 feita pela própria equipe)
    SELECT a.co_dim_profissional_1, a.co_dim_cbo_1, a.co_dim_unidade_saude_1, a.co_dim_tempo,
           CASE WHEN c.cat = 'EMULTI' THEN 'Atendimento individual' ELSE 'Visita domiciliar' END, 1
    FROM tb_fat_atendimento_domiciliar a
    JOIN cbo c ON c.id = a.co_dim_cbo_1 AND c.cat IS NOT NULL
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)

    UNION ALL
    -- 11) Ficha de Atividade Coletiva: conta para o responsável e para cada profissional participante.
    --     A mesma reunião costuma ser registrada por várias pessoas da equipe, cada uma listando as outras como
    --     participantes; por isso conta 1 por profissional + unidade + dia + turno + tipo de atividade.
    SELECT r.prof, r.cbo, r.und, r.co_dim_tempo,
           CASE WHEN c.cat = 'EMULTI' AND ta.cod IN ('1', '2')      THEN 'Reunião por equipe (mensal)'
                WHEN c.cat = 'EMULTI' AND ta.cod = '3'             THEN 'Ação intersetorial'
                WHEN c.cat = 'EMULTI' AND ta.cod IN ('4', '5', '6') THEN 'Educação em saúde + atendimento em grupo (eMulti)'
                WHEN c.cat <> 'EMULTI' AND ta.cod = '1'            THEN 'Reunião de equipe'
                WHEN c.cat <> 'EMULTI' AND ta.cod IN ('4', '5', '6') THEN 'Grupo educativo'
           END, 1
    FROM (
        SELECT ac.co_dim_profissional AS prof, ac.co_dim_cbo AS cbo, ac.co_dim_unidade_saude AS und, ac.co_dim_tempo,
               ac.co_dim_turno, ac.co_dim_tipo_atividade
        FROM tb_fat_atividade_coletiva ac
        WHERE ac.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
        UNION                                   -- UNION (e não UNION ALL): o mesmo encontro registrado várias vezes conta 1
        SELECT pp.co_dim_profssinal_participante, pp.co_dim_cbo_participante, ac.co_dim_unidade_saude, ac.co_dim_tempo,
               ac.co_dim_turno, ac.co_dim_tipo_atividade
        FROM tb_fat_atvdd_coletiva_propart pp
        JOIN tb_fat_atividade_coletiva ac ON ac.co_seq_fat_atividade_coletiva = pp.co_fat_atividade_coletiva
        WHERE ac.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
          AND pp.co_dim_profssinal_participante > 1
    ) r
    JOIN cbo c ON c.id = r.cbo AND c.cat IS NOT NULL
    JOIN tipo_ativ ta ON ta.id = r.co_dim_tipo_atividade
),

-- ---------------------------------------------------------------------------------------------------
-- Soma por profissional (pelo nome), unidade, CBO, atividade e semana
-- ---------------------------------------------------------------------------------------------------
ev_nomeado AS (
    SELECT upper(trim(p.no_profissional)) AS profissional, u.nu_cnes AS cnes, trim(u.no_unidade_saude) AS unidade,
           c.nu_cbo AS cbo, c.cat, e.atividade,
           least((e.tempo % 100 - 1) / 7 + 1, 4) AS semana,           -- dia do mês → semana 1..4
           e.qtd
    FROM ev e
    JOIN tb_dim_profissional p   ON p.co_seq_dim_profissional = e.prof
    JOIN tb_dim_unidade_saude u  ON u.co_seq_dim_unidade_saude = e.und
    JOIN cbo c                   ON c.id = e.cbo
    WHERE e.atividade IS NOT NULL AND e.prof > 1 AND e.und > 1
      AND p.no_profissional IS NOT NULL
      AND (NOT EXISTS (SELECT 1 FROM unidades_filtro) OR u.nu_cnes IN (SELECT cnes FROM unidades_filtro))
),
soma AS (
    SELECT profissional, cnes, unidade, cbo, atividade,
           sum(qtd) FILTER (WHERE semana = 1) AS s1, sum(qtd) FILTER (WHERE semana = 2) AS s2,
           sum(qtd) FILTER (WHERE semana = 3) AS s3, sum(qtd) FILTER (WHERE semana = 4) AS s4
    FROM ev_nomeado
    GROUP BY profissional, cnes, unidade, cbo, atividade
),
-- Todo profissional que produziu algo na unidade recebe todas as atividades da sua categoria (as sem registro saem com 0).
pessoas AS (
    SELECT DISTINCT profissional, cnes, unidade, cbo, cat FROM ev_nomeado
),

-- ---------------------------------------------------------------------------------------------------
-- População cadastrada pelo ACS: pessoas cuja ficha de cadastro individual mais recente (até o fim do mês)
-- foi feita por ele, sem saída do território, ficha ativa e sem recusa (armadilhas 5 e 13).
-- ---------------------------------------------------------------------------------------------------
cad AS (
    SELECT DISTINCT ON (pessoa) pessoa, prof, und, ativo
    FROM (
        SELECT coalesce('c' || fc.co_cidadao, 'p' || nullif(trim(f.nu_cpf_cidadao), ''), 'n' || nullif(trim(f.nu_cns), ''),
                        'f' || f.co_seq_fat_cad_individual) AS pessoa,
               f.co_dim_profissional AS prof, f.co_dim_unidade_saude AS und, f.co_dim_tempo, f.co_seq_fat_cad_individual,
               (coalesce(f.st_ficha_inativa, 0) = 0 AND coalesce(f.st_recusa_cadastro, 0) = 0
                AND lower(coalesce(s.ds_dim_tipo_saida_cadastro, '')) !~ '(obito|óbito|mudan)') AS ativo
        FROM tb_fat_cad_individual f
        LEFT JOIN tb_fat_cidadao_pec fc ON fc.co_seq_fat_cidadao_pec = f.co_fat_cidadao_pec
        LEFT JOIN tb_dim_tipo_saida_cadastro s ON s.co_seq_dim_tipo_saida_cadastro = f.co_dim_tipo_saida_cadastro
        WHERE f.co_dim_tempo <= (SELECT fim FROM periodo)
    ) x
    ORDER BY pessoa, co_dim_tempo DESC, co_seq_fat_cad_individual DESC
),
populacao AS (
    SELECT upper(trim(p.no_profissional)) AS profissional, u.nu_cnes AS cnes, count(*) AS pessoas
    FROM cad
    JOIN tb_dim_profissional p  ON p.co_seq_dim_profissional = cad.prof
    JOIN tb_dim_unidade_saude u ON u.co_seq_dim_unidade_saude = cad.und
    WHERE cad.ativo
    GROUP BY 1, 2
)

-- ---------------------------------------------------------------------------------------------------
-- Resultado (os nomes das colunas são os que o importador do sistema reconhece: não altere)
-- ---------------------------------------------------------------------------------------------------
SELECT to_char(pr.inicio, 'YYYY-MM')                                   AS competencia,
       g.cnes                                                          AS cnes,
       g.unidade                                                       AS unidade,
       g.cbo                                                           AS cbo,
       g.profissional                                                  AS profissional,
       g.atividade                                                     AS atividade,
       CASE WHEN pr.inicio + 0  >= CURRENT_DATE THEN NULL ELSE coalesce(s.s1, 0) END AS semana_1,
       CASE WHEN pr.inicio + 7  >= CURRENT_DATE THEN NULL ELSE coalesce(s.s2, 0) END AS semana_2,
       CASE WHEN pr.inicio + 14 >= CURRENT_DATE THEN NULL ELSE coalesce(s.s3, 0) END AS semana_3,
       CASE WHEN pr.inicio + 21 >= CURRENT_DATE THEN NULL ELSE coalesce(s.s4, 0) END AS semana_4,
       coalesce(s.s1, 0) + coalesce(s.s2, 0) + coalesce(s.s3, 0) + coalesce(s.s4, 0) AS total_mes,
       CASE WHEN g.cat = 'ACS' THEN pop.pessoas END                    AS "População vinculada (ACS)"
FROM (
    SELECT pe.*, gr.ordem, gr.atividade FROM pessoas pe JOIN grade gr ON gr.cat = pe.cat
) g
CROSS JOIN periodo pr
LEFT JOIN soma s
       ON s.profissional = g.profissional AND s.cnes IS NOT DISTINCT FROM g.cnes AND s.cbo = g.cbo AND s.atividade = g.atividade
LEFT JOIN populacao pop
       ON g.cat = 'ACS' AND pop.profissional = g.profissional AND pop.cnes IS NOT DISTINCT FROM g.cnes
ORDER BY g.unidade, g.profissional, g.cbo, g.ordem;
