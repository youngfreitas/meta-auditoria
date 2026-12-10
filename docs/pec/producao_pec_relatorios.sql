-- =====================================================================================================
-- Produção mensal por profissional, unidade e atividade, calculada como no "Mapa de relatórios do PEC"
-- (PASSO_A_PASSO_RELATORIOS_PEC.html): o mesmo relatório e as mesmas somas e subtrações que se fazem
-- à mão para preencher a planilha, agora direto do banco.
--
-- Banco: e-SUS APS PEC 5.5 ou 5.6 (PostgreSQL 9.6 a 16). Lê só o Data Warehouse do PEC (tb_fat_* e tb_dim_*).
-- Uso: SOMENTE LEITURA. Antes de rodar:
--     SET default_transaction_read_only = on;
--     SET statement_timeout = '10min';
--
-- O que muda a cada mês: só a data em "params" (primeiro dia do mês da competência).
-- Saída: uma linha por profissional + unidade + atividade, com a produção de cada semana do mês, no mesmo
-- formato de producao_pec.sql (a tela Importação do sistema lê este arquivo igual). As colunas a mais
-- (de_cid_z760_z01, de_ciap_a98, relatorio_pec, item_mapa) são só para conferência: o importador não grava.
--
-- De onde sai cada número (igual ao mapa):
--   ACS          Visita domiciliar ........... Relatório de visita domiciliar e territorial (todos os registros)
--                Reunião de equipe ........... Relatório de atividade coletiva: tipos 01 + 02 + 03
--                Grupo educativo ............. Relatório de atividade coletiva: tipos 04 + 05 + 06 + 07
--   Médicos      Consultas agendadas ......... Relatório de atendimento individual: Consulta agendada + Consulta
--                                              agendada programada; + CID-10 Z76.0 + CID-10 Z01
--                Consulta demanda espontânea . Consulta no dia + Escuta inicial + Urgência; − CID Z76.0 − CID Z01
--                Visita domiciliar ........... mesmo relatório: local de atendimento "Domicílio"
--                Reunião de equipe / Grupo ... como no ACS
--   eMulti       Atendimento individual e compartilhado ... Resumo de produção (nominal)
--                Educação em saúde + atendimento em grupo . atividade coletiva tipos 04 + 05
--                Reunião por equipe (mensal) .............. atividade coletiva tipos 01 + 02
--                Ação intersetorial ....................... atividade coletiva tipo 03
--   Enfermeiros  Consulta demanda espontânea . Consulta no dia + Escuta inicial + Urgência; − CIAP A98
--                Consultas agendadas ......... Consulta agendada + Consulta agendada programada; + CIAP A98
--                Procedimento de enfermagem .. Relatório de procedimentos individualizados, exceto os que têm
--                                              "Atendimento" ou "Consulta" no nome
--   Técnicos     Grupo educativo / Reunião ... "Atividade coletiva" do Resumo de produção (04 a 07 / 01 a 03)
--                Atribuição da função ........ todos os procedimentos (procedimentos individualizados) + vacinação
--                Visita domiciliar ........... procedimentos individualizados de visita domiciliar
--   Dentistas    Visita domiciliar, Consultas agendadas, Consultas de urgência (= demanda espontânea) e
--                Procedimentos ............... Relatório de atendimento odontológico individual; procedimentos:
--                                              soma de todos, menos os que têm "consulta" ou "atendimento" no nome
--                Reunião de equipe / Grupo ... como no ACS
--
-- Semanas: as mesmas do sistema (S1 = dias 1 a 7, S2 = 8 a 14, S3 = 15 a 21, S4 = dia 22 ao fim do mês).
-- Semana que ainda não começou sai em branco (o sistema entende "não informado" e não "zero").
--
-- Não sai nenhum dado de paciente (nome, CPF, CNS ou data de nascimento): só contagens.
-- =====================================================================================================
WITH params AS (
    SELECT DATE '2026-11-01' AS inicio,                      -- <<< ALTERE: primeiro dia da competência
           -- CID Z76.0/Z01 (médico) e CIAP A98 (enfermeiro): saem da demanda espontânea e vão para a agendada.
           --   true  = exatamente como na planilha: todo atendimento com o código, de qualquer tipo.
           --   false = só os atendimentos de demanda espontânea (um atendimento agendado com o código não
           --           conta duas vezes na agendada e a demanda espontânea nunca fica negativa).
           true AS cid_como_planilha
),
unidades_filtro AS (
    -- CNES (7 dígitos) das 21 UBS do Lote I (as equipes eMulti atendem nelas). Lista vazia = todas as unidades.
    SELECT unnest(ARRAY['2069911', '2069954', '2069962', '2069970', '2069997', '2070014', '2070022',
                        '2070030', '2070049', '2070057', '2070065', '2702568', '2702584', '2702819',
                        '4050754', '6825478', '6825494', '6825508', '6825516', '6825532', '6825540']::text[]) AS cnes
),
periodo AS (
    SELECT inicio, cid_como_planilha,
           to_char(inicio, 'YYYYMMDD')::bigint                                              AS ini,
           to_char((inicio + INTERVAL '1 month' - INTERVAL '1 day')::date, 'YYYYMMDD')::bigint AS fim
    FROM params
),

-- ---------------------------------------------------------------------------------------------------
-- Categoria do profissional, pelo CBO (as abas do mapa).
-- ---------------------------------------------------------------------------------------------------
cbo AS (
    SELECT co_seq_dim_cbo AS id, nu_cbo,
           CASE
               WHEN nu_cbo IN ('515105', '322255')                                   THEN 'ACS'    -- ACS e técnico em ACS (antes de 3222%)
               WHEN nu_cbo LIKE '2251%' OR nu_cbo LIKE '2252%' OR nu_cbo LIKE '2253%' THEN 'MED'    -- médicos
               WHEN nu_cbo LIKE '2235%'                                              THEN 'ENF'    -- enfermeiros
               WHEN nu_cbo LIKE '3222%'                                              THEN 'TEC'    -- técnicos/aux. de enfermagem
               WHEN nu_cbo LIKE '2232%'                                              THEN 'DENT'   -- cirurgiões-dentistas
               WHEN nu_cbo LIKE '2516%' OR nu_cbo LIKE '2236%' OR nu_cbo LIKE '2238%'
                 OR nu_cbo LIKE '2237%' OR nu_cbo LIKE '2515%'                       THEN 'EMULTI' -- assist. social, fisio, fono, nutri, psicólogo
           END AS cat                                 -- ASB (3224%) e endemias (515140) não estão no mapa
    FROM tb_dim_cbo
),
-- Itens de cada aba do mapa, na mesma ordem. "atividade" = nome da meta no sistema (o importador casa por ele).
grade (cat, ordem, atividade, relatorio_pec, item_mapa) AS (
    VALUES ('ACS', 1, 'Visita domiciliar'::text, 'Relatório de visita domiciliar e territorial'::text, 'Visitas domiciliares e territoriais'::text),
           ('ACS', 2, 'Reunião de equipe', 'Relatório de atividade coletiva', 'Reunião de equipe'),
           ('ACS', 3, 'Grupo educativo', 'Relatório de atividade coletiva', 'Grupo educativo'),
           ('MED', 1, 'Consultas agendadas', 'Relatório de atendimento individual', 'Consulta agendada'),
           ('MED', 2, 'Consulta demanda espontânea', 'Relatório de atendimento individual', 'Consulta de demanda espontânea'),
           ('MED', 3, 'Visita domiciliar', 'Relatório de atendimento individual', 'Visita domiciliar'),
           ('MED', 4, 'Reunião de equipe', 'Relatório de atividade coletiva', 'Reunião de equipe'),
           ('MED', 5, 'Grupo educativo', 'Relatório de atividade coletiva', 'Grupo educativo'),
           ('EMULTI', 1, 'Atendimento individual', 'Resumo de produção', 'Atendimento compartilhado e individual'),
           ('EMULTI', 2, 'Atendimento compartilhado', 'Resumo de produção', 'Atendimento compartilhado e individual'),
           ('EMULTI', 3, 'Educação em saúde + atendimento em grupo (eMulti)', 'Resumo de produção', 'Atendimento compartilhado e individual'),
           ('EMULTI', 4, 'Reunião por equipe (mensal)', 'Relatório de atividade coletiva', 'Reunião de equipe'),
           ('EMULTI', 5, 'Ação intersetorial', 'Relatório de atividade coletiva', 'Ação intersetorial'),
           ('ENF', 1, 'Consulta demanda espontânea', 'Relatório de atendimento individual', 'Consulta de demanda espontânea'),
           ('ENF', 2, 'Consultas agendadas', 'Relatório de atendimento individual', 'Consulta agendada'),
           ('ENF', 3, 'Procedimento de enfermagem', 'Relatório de procedimentos individualizados', 'Procedimentos de enfermagem'),
           ('TEC', 1, 'Grupo educativo', 'Resumo de produção', 'Atividade coletiva'),
           ('TEC', 2, 'Reunião de equipe', 'Resumo de produção', 'Atividade coletiva'),
           ('TEC', 3, 'Atribuição da função', 'Relatório de procedimentos individualizados + Resumo de produção', 'Atribuição da função / Produção técnica (com vacinação)'),
           ('TEC', 4, 'Visita domiciliar', 'Relatório de procedimentos individualizados', 'Visita domiciliar'),
           ('DENT', 1, 'Visita domiciliar', 'Relatório de atendimento odontológico individual', 'Visita domiciliar'),
           ('DENT', 2, 'Consultas agendadas', 'Relatório de atendimento odontológico individual', 'Consulta agendada'),
           ('DENT', 3, 'Consultas de urgência', 'Relatório de atendimento odontológico individual', 'Consulta de demanda espontânea'),
           ('DENT', 4, 'Procedimentos', 'Relatório de atendimento odontológico individual', 'Procedimentos'),
           ('DENT', 5, 'Reunião de equipe', 'Relatório de atividade coletiva', 'Reunião de equipe'),
           ('DENT', 6, 'Grupo educativo', 'Relatório de atividade coletiva', 'Grupo educativo')
),

-- ---------------------------------------------------------------------------------------------------
-- Classificações lidas pela descrição da dimensão (os ids mudam entre instalações).
-- ---------------------------------------------------------------------------------------------------
tipo_atd AS (                          -- os 5 tipos do mapa: AG = Consulta agendada, Consulta agendada programada
    SELECT co_seq_dim_tipo_atendimento AS id, --        DE = Consulta no dia, Escuta inicial, Urgência
           CASE WHEN lower(ds_tipo_atendimento) ~ '(agendad|programad|cuidado continuado)' THEN 'AG'
                WHEN lower(ds_tipo_atendimento) ~ '(no dia|escuta|orienta|urg)'           THEN 'DE' END AS classe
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
proc AS (                              -- procedimentos: "consulta/atendimento" no nome (excluídos) e visita domiciliar
    SELECT co_seq_dim_procedimento AS id,
           lower(ds_proced) ~ '(consulta|atendimento)' AS consulta,
           lower(ds_proced) ~ 'visita'                AS visita
    FROM tb_dim_procedimento
),

-- ---------------------------------------------------------------------------------------------------
-- Atendimento individual de médico e enfermeiro, com os códigos que mudam de agendada para espontânea
-- ---------------------------------------------------------------------------------------------------
atd AS (
    SELECT a.co_dim_profissional_1 AS prof, a.co_dim_cbo_1 AS cbo, a.co_dim_unidade_saude_1 AS und, a.co_dim_tempo AS tempo,
           c.cat, t.classe, (d.id IS NOT NULL) AS domicilio,
           -- quantos códigos o relatório mostra neste atendimento (o CID fica gravado sem ponto: Z76.0 = Z760)
           CASE WHEN c.cat = 'MED' THEN (coalesce(a.ds_filtro_cids, '') ~ '\|Z760\|')::int
                                      + (coalesce(a.ds_filtro_cids, '') ~ '\|Z01')::int
                ELSE (coalesce(a.ds_filtro_ciaps, '') ~ '\|A98\|')::int END AS cod
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_1 AND c.cat IN ('MED', 'ENF')
    LEFT JOIN tipo_atd t ON t.id = a.co_dim_tipo_atendimento
    LEFT JOIN local_domicilio d ON d.id = a.co_dim_local_atendimento
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
),
-- códigos que passam da demanda espontânea para a consulta agendada
movido AS (
    SELECT prof, cbo, und, tempo, cat,
           CASE WHEN (SELECT cid_como_planilha FROM periodo) THEN cod
                WHEN classe = 'DE' THEN least(cod, 1) ELSE 0 END AS qtd
    FROM atd
),

-- ---------------------------------------------------------------------------------------------------
-- Eventos de produção: (profissional, cbo, unidade, dia, atividade, quantidade)
-- ---------------------------------------------------------------------------------------------------
ev AS (
    -- 1) Médicos e enfermeiros: consultas pelo tipo de atendimento (agendada / demanda espontânea)
    SELECT prof, cbo, und, tempo,
           CASE classe WHEN 'AG' THEN 'Consultas agendadas'::text WHEN 'DE' THEN 'Consulta demanda espontânea'::text END AS atividade,
           1 AS qtd
    FROM atd

    UNION ALL
    -- 2) Médicos e enfermeiros: + CID Z76.0/Z01 (médico) ou CIAP A98 (enfermeiro) na agendada, − na espontânea
    SELECT prof, cbo, und, tempo, 'Consultas agendadas'::text, qtd FROM movido WHERE qtd > 0
    UNION ALL
    SELECT prof, cbo, und, tempo, 'Consulta demanda espontânea'::text, -qtd FROM movido WHERE qtd > 0

    UNION ALL
    -- 3) Médicos: visita domiciliar = atendimento individual com local "Domicílio" (mesmo relatório)
    SELECT prof, cbo, und, tempo, 'Visita domiciliar'::text, 1 FROM atd WHERE cat = 'MED' AND domicilio

    UNION ALL
    -- 4) eMulti (Resumo de produção, nominal): atendimento individual e compartilhado
    SELECT a.co_dim_profissional_1, a.co_dim_cbo_1, a.co_dim_unidade_saude_1, a.co_dim_tempo,
           CASE WHEN a.co_dim_profissional_2 > 1 THEN 'Atendimento compartilhado'::text   -- id 1 = não informado
                ELSE 'Atendimento individual'::text END, 1
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_1 AND c.cat = 'EMULTI'
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
    UNION ALL
    SELECT a.co_dim_profissional_2, a.co_dim_cbo_2, coalesce(a.co_dim_unidade_saude_2, a.co_dim_unidade_saude_1), a.co_dim_tempo,
           'Atendimento compartilhado'::text, 1
    FROM tb_fat_atendimento_individual a
    JOIN cbo c ON c.id = a.co_dim_cbo_2 AND c.cat = 'EMULTI'
    WHERE a.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND a.co_dim_profissional_2 > 1

    UNION ALL
    -- 5) Relatório de procedimentos individualizados (Ficha de Procedimentos, uma linha por procedimento)
    --    Enfermeiro: tudo, exceto "Atendimento"/"Consulta" no nome.
    --    Técnico: todos os procedimentos vão para Atribuição da função; os de visita também para Visita domiciliar.
    SELECT p.co_dim_profissional, p.co_dim_cbo, p.co_dim_unidade_saude, p.co_dim_tempo, x.atividade, 1
    FROM tb_fat_proced_atend_proced p
    JOIN cbo c ON c.id = p.co_dim_cbo AND c.cat IN ('ENF', 'TEC')
    LEFT JOIN proc pr ON pr.id = p.co_dim_procedimento
    CROSS JOIN LATERAL (
        SELECT 'Procedimento de enfermagem'::text AS atividade WHERE c.cat = 'ENF' AND NOT coalesce(pr.consulta, false)
        UNION ALL SELECT 'Atribuição da função' WHERE c.cat = 'TEC'
        UNION ALL SELECT 'Visita domiciliar'    WHERE c.cat = 'TEC' AND coalesce(pr.visita, false)
    ) x
    WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND p.co_dim_procedimento > 1

    UNION ALL
    -- 6) Técnico: vacinação do Resumo de produção (doses aplicadas; transcrição de caderneta não conta)
    SELECT v.co_dim_profissional, v.co_dim_cbo, v.co_dim_unidade_saude, v.co_dim_tempo, 'Atribuição da função'::text, 1
    FROM tb_fat_vacinacao_vacina v
    JOIN cbo c ON c.id = v.co_dim_cbo AND c.cat = 'TEC'
    WHERE v.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND coalesce(v.st_registro_anterior, 0) = 0

    UNION ALL
    -- 7) Dentista: Relatório de atendimento odontológico individual (local e tipo de atendimento)
    SELECT o.co_dim_profissional_1, o.co_dim_cbo_1, o.co_dim_unidade_saude_1, o.co_dim_tempo, x.atividade, 1
    FROM tb_fat_atendimento_odonto o
    JOIN cbo c ON c.id = o.co_dim_cbo_1 AND c.cat = 'DENT'
    LEFT JOIN tipo_atd t ON t.id = o.co_dim_tipo_atendimento
    LEFT JOIN local_domicilio d ON d.id = o.co_dim_local_atendimento
    CROSS JOIN LATERAL (
        SELECT 'Visita domiciliar'::text AS atividade WHERE d.id IS NOT NULL
        UNION ALL SELECT 'Consultas agendadas'   WHERE t.classe = 'AG'
        UNION ALL SELECT 'Consultas de urgência' WHERE t.classe = 'DE'
    ) x
    WHERE o.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)

    UNION ALL
    -- 8) Dentista: procedimentos do atendimento odontológico (soma da quantidade), menos consulta/atendimento
    SELECT p.co_dim_profissional_1, p.co_dim_cbo_1, p.co_dim_unidade_saude_1, p.co_dim_tempo,
           'Procedimentos'::text, coalesce(p.qt_procedimentos, 1)
    FROM tb_fat_atend_odonto_proced p
    JOIN cbo c ON c.id = p.co_dim_cbo_1 AND c.cat = 'DENT'
    LEFT JOIN proc pr ON pr.id = p.co_dim_procedimento
    WHERE p.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)
      AND p.co_dim_procedimento > 1
      AND NOT coalesce(pr.consulta, false)

    UNION ALL
    -- 9) ACS: Relatório de visita domiciliar e territorial (todos os registros de visita, qualquer desfecho)
    SELECT v.co_dim_profissional, v.co_dim_cbo, v.co_dim_unidade_saude, v.co_dim_tempo, 'Visita domiciliar'::text, 1
    FROM tb_fat_visita_domiciliar v
    JOIN cbo c ON c.id = v.co_dim_cbo AND c.cat = 'ACS'
    WHERE v.co_dim_tempo BETWEEN (SELECT ini FROM periodo) AND (SELECT fim FROM periodo)

    UNION ALL
    -- 10) Relatório de atividade coletiva: conta para o responsável e para cada profissional participante.
    --     A mesma reunião costuma ser registrada por várias pessoas da equipe, cada uma listando as outras como
    --     participantes; por isso conta 1 por profissional + unidade + dia + turno + tipo de atividade.
    SELECT r.prof, r.cbo, r.und, r.co_dim_tempo,
           CASE WHEN c.cat = 'EMULTI' AND ta.cod IN ('1', '2')           THEN 'Reunião por equipe (mensal)'::text
                WHEN c.cat = 'EMULTI' AND ta.cod = '3'                  THEN 'Ação intersetorial'::text
                WHEN c.cat = 'EMULTI' AND ta.cod IN ('4', '5')           THEN 'Educação em saúde + atendimento em grupo (eMulti)'::text
                WHEN c.cat <> 'EMULTI' AND ta.cod IN ('1', '2', '3')      THEN 'Reunião de equipe'::text
                WHEN c.cat <> 'EMULTI' AND ta.cod IN ('4', '5', '6', '7') THEN 'Grupo educativo'::text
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
    JOIN cbo c ON c.id = r.cbo AND c.cat IN ('ACS', 'MED', 'TEC', 'DENT', 'EMULTI')   -- enfermeiro não tem no mapa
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
-- Todo profissional que produziu algo na unidade recebe todos os itens da sua aba (os sem registro saem com 0).
pessoas AS (
    SELECT DISTINCT profissional, cnes, unidade, cbo, cat FROM ev_nomeado
),
-- Para conferência: quanto foi tirado da demanda espontânea (e posto na agendada) no mês
codigos AS (
    SELECT upper(trim(p.no_profissional)) AS profissional, u.nu_cnes AS cnes, c.nu_cbo AS cbo, m.cat, sum(m.qtd) AS qtd
    FROM movido m
    JOIN tb_dim_profissional p   ON p.co_seq_dim_profissional = m.prof
    JOIN tb_dim_unidade_saude u  ON u.co_seq_dim_unidade_saude = m.und
    JOIN cbo c                   ON c.id = m.cbo
    WHERE m.prof > 1 AND m.und > 1
    GROUP BY 1, 2, 3, 4
)

-- ---------------------------------------------------------------------------------------------------
-- Resultado (as 11 primeiras colunas têm os nomes que o importador do sistema reconhece: não altere)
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
       CASE WHEN g.cat = 'MED' AND g.atividade = 'Consulta demanda espontânea' THEN coalesce(cd.qtd, 0) END AS de_cid_z760_z01,
       CASE WHEN g.cat = 'ENF' AND g.atividade = 'Consulta demanda espontânea' THEN coalesce(cd.qtd, 0) END AS de_ciap_a98,
       g.relatorio_pec                                                 AS relatorio_pec,
       g.item_mapa                                                     AS item_mapa
FROM (
    SELECT pe.*, gr.ordem, gr.atividade, gr.relatorio_pec, gr.item_mapa FROM pessoas pe JOIN grade gr ON gr.cat = pe.cat
) g
CROSS JOIN periodo pr
LEFT JOIN soma s
       ON s.profissional = g.profissional AND s.cnes IS NOT DISTINCT FROM g.cnes AND s.cbo = g.cbo AND s.atividade = g.atividade
LEFT JOIN codigos cd
       ON cd.profissional = g.profissional AND cd.cnes IS NOT DISTINCT FROM g.cnes AND cd.cbo = g.cbo
ORDER BY g.unidade, g.profissional, g.cbo, g.ordem;
