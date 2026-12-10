# Produção do PEC (e-SUS APS) para o Meta Auditoria

Este pacote serve para pedir ao TI um arquivo mensal com a produção de cada profissional, de cada unidade, já no formato que a tela **Importação** do sistema lê. Com ele, a produção semanal é preenchida pela importação, sem digitação.

| Arquivo | Para quê |
|---|---|
| [`producao_pec.sql`](producao_pec.sql) | Consulta que o TI roda no banco do PEC (só leitura). Muda só a data da competência. |
| [`modelo_producao_pec.csv`](modelo_producao_pec.csv) | Exemplo do arquivo que deve voltar (dados fictícios). |
| Este LEIA-ME | O que o sistema usa, de onde sai cada número e o que conferir. |
| [`producao_pec_relatorios.sql`](producao_pec_relatorios.sql) | Variante que calcula **exatamente como o Mapa de relatórios do PEC** (mesmos relatórios, somas e subtrações da planilha). Mesmo formato de saída; ver seção 6. |

---

## 1. Como o sistema acompanha a produção (resumo)

- **Competência** = um mês. Cada competência tem 4 semanas: S1 = dias 1 a 7, S2 = 8 a 14, S3 = 15 a 21, S4 = dia 22 ao fim do mês.
- **Vínculo** = profissional + unidade + cargo + carga horária, no mês.
- Cada vínculo recebe as **metas do plano de trabalho** do seu cargo (Contrato 69/2025; a partir de Julho/2026, as do 1º Aditivo).
- Para cada meta, lança-se a **produção de cada semana**. O sistema calcula meta mensal, meta da semana (o saldo é redistribuído entre as semanas que faltam), o que falta e a situação (atingida, em andamento, não atingida).
- Semana **em branco** = "não informada" (o sistema supõe que a meta será cumprida). Semana com **0** = zero confirmado (o saldo vai para as semanas seguintes). Por isso a consulta deixa em branco as semanas que ainda não começaram.
- Para o ACS, o sistema também guarda a **população vinculada** do mês.

### Atividades que o sistema usa (Lote I) e de onde vêm no PEC

| Cargo no sistema (CBO) | Atividade no sistema | Fonte no PEC (Data Warehouse) |
|---|---|---|
| Médico da ESF (2251xx) e Enfermeiro da ESF (2235xx) | Consultas agendadas | Atendimento individual, tipo "agendada" ou "cuidado continuado", fora do domicílio |
| | Consulta demanda espontânea | Atendimento individual, tipo "espontânea / escuta / no dia / urgência", fora do domicílio |
| | Visita domiciliar | Atendimento individual com local "Domicílio" + Ficha de Visita Domiciliar (realizadas) + Ficha de Atendimento Domiciliar |
| | Grupo educativo | Atividade coletiva tipos 04, 05 e 06 (responsável ou participante) |
| | Reunião de equipe | Atividade coletiva tipo 01 (responsável ou participante) |
| Enfermeiro da ESF | Procedimento de enfermagem | Ficha de Procedimentos (sem escuta inicial) + procedimentos registrados no atendimento individual (sem códigos de consulta 030101…) |
| Técnico de Enfermagem (3222xx) | Atribuição da função | Ficha de Procedimentos (inclui escuta inicial: PA, glicemia, antropometria) + vacinas aplicadas |
| | Visita domiciliar, Grupo educativo, Reunião de equipe | como acima |
| ACS (515105 e técnico em ACS 322255) | Visita domiciliar | Ficha de Visita Domiciliar, desfecho "realizada" |
| | Grupo educativo, Reunião de equipe | como acima |
| | População vinculada (ACS) | Pessoas cuja ficha de cadastro individual mais recente foi feita pelo ACS, ativa e sem saída do território |
| Cirurgião-dentista (2232xx) | Consultas agendadas / Consultas de urgência | Atendimento odontológico, tipo agendada / espontânea ou urgência |
| | Procedimentos | Procedimentos odontológicos (soma da quantidade, sem códigos de consulta) + Ficha de Procedimentos |
| | Visita domiciliar, Grupo educativo, Reunião de equipe | como acima |
| Auxiliar em Saúde Bucal (3224xx) | Auxílio em consultas agendadas / de urgência | Atendimento odontológico em que é o 2º profissional |
| | Procedimentos | Procedimentos odontológicos dos atendimentos em que é o 2º profissional + Ficha de Procedimentos |
| eMulti: assistente social, fisioterapeuta, fonoaudiólogo, nutricionista, psicólogo | Atendimento individual, Atendimento compartilhado, Educação em saúde + atendimento em grupo (eMulti), Ação intersetorial | O sistema **soma** estas linhas, de todas as UBS, na meta **Atuação eMulti** |
| | Reunião por equipe (mensal) | Atividade coletiva tipos 01 e 02; vai para a meta **Reunião por equipe** |

**Não vêm do PEC** (continuam manuais): "Administrativo" (enfermeiro), "Demanda característica da unidade" (ACS) e "Total de atendimentos e atividades/semana" (linha de resumo, que o sistema não usa no cálculo).

---

## 2. Pedido ao TI

> Rodar `producao_pec.sql` no banco do e-SUS PEC, **com usuário só de leitura**, uma vez por mês (e, se quiserem, toda semana durante o mês), e nos mandar o resultado em **CSV, UTF-8, separador ponto e vírgula, com cabeçalho**, com o nome `producao_pec_AAAA-MM.csv`. A consulta não devolve nome, CPF, CNS ou data de nascimento de paciente: só contagens por profissional.

### O que alterar na consulta

1. Linha `SELECT DATE '2026-11-01' AS inicio`: trocar pelo primeiro dia do mês desejado.
2. `unidades_filtro` já traz os CNES das 21 UBS do Lote I (assim não vem produção de CAPS, SAMU, CEM etc.). Se uma UBS entrar ou sair do contrato, ajustar a lista.

### Como rodar (psql 12 ou mais novo, PowerShell)

```powershell
$env:PGOPTIONS = "-c default_transaction_read_only=on -c statement_timeout=600000"
```

```powershell
psql -h SERVIDOR -p 5433 -U usuario_leitura -d esus -f producao_pec.sql --csv -P csv_fieldsep=';' -o producao_pec_2026-11.csv
```

No DBeaver ou pgAdmin: executar a consulta e exportar o resultado como CSV, codificação UTF-8, delimitador `;`, com cabeçalho. Não renomear as colunas.

### Formato do arquivo

Uma linha por **profissional + unidade + atividade**:

| Coluna | Conteúdo |
|---|---|
| `competencia` | AAAA-MM (só para conferência; o importador não usa) |
| `cnes` | CNES da unidade, 7 dígitos |
| `unidade` | Nome da unidade no PEC |
| `cbo` | CBO do profissional (usado para desempatar) |
| `profissional` | Nome do profissional |
| `atividade` | Nome da atividade, igual ao das metas do sistema |
| `semana_1` … `semana_4` | Produção de cada semana. Em branco = semana ainda não começou |
| `total_mes` | Soma das semanas |
| `População vinculada (ACS)` | Só nas linhas de ACS |

Todo profissional que teve alguma produção na unidade recebe todas as atividades do seu cargo; atividade sem registro sai com 0.

---

## 3. Como importar no sistema

1. Escolher a competência certa (o CSV do PEC não informa o mês ao importador; o sistema avisa).
2. Menu **Importação** → enviar o CSV.
3. Revisar meta por meta (lançado × arquivo × resultado). Para reimportar o mesmo mês com dados mais novos, use **Substituir**. **Somar** duplica a produção.
4. Aprovar e gravar. O sistema guarda a impressão digital do arquivo e avisa se ele for enviado de novo.

---

## 4. O que conferir antes de usar para valer

**Para casar as linhas com as metas:**

- **CNES das unidades.** Hoje nenhuma unidade do sistema tem CNES cadastrado, então o importador casa pelo **nome da unidade**, que precisa ser igual ao do PEC (maiúsculas e acentos não importam). Cadastrar o CNES de cada UBS em **Acompanhamento › Unidades** resolve isso de vez.
- **Nome do profissional.** O importador casa pelo nome. Grafias diferentes entre o sistema e o PEC (abreviações, nome de casada) caem em "profissional não encontrado nessa unidade" e precisam ser corrigidas num dos lados.
- **Profissional em duas equipes eMulti** no mesmo mês: o PEC informa a UBS, não a equipe eMulti, e o importador recusa a linha como "mais de uma meta possível". Essas linhas precisam ser lançadas à mão.
- **Semanas fora do padrão.** A consulta usa as 4 semanas padrão. Se uma competência tiver semanas editadas no sistema, a divisão por semana precisa ser ajustada.

**Regras de contagem a confirmar com a coordenação** (as escolhas atuais estão comentadas na consulta e são fáceis de mudar):

1. **Visita domiciliar do ACS:** conta só desfecho "realizada" (recusada e ausente ficam de fora).
2. **Grupo educativo:** atividade coletiva tipos 04 (educação em saúde), 05 (atendimento em grupo) e 06 (avaliação/procedimento coletivo). O tipo 07 (mobilização social) fica de fora.
3. **Reunião de equipe:** só o tipo 01. Reuniões com outras equipes (02) e intersetoriais (03) contam apenas para a eMulti.
4. **Escuta inicial:** registrada como atendimento individual, conta como demanda espontânea; registrada na Ficha de Procedimentos, conta para o técnico (Atribuição da função) e não para o enfermeiro.
5. **Procedimento de enfermagem e Procedimentos (odonto):** códigos de consulta (030101…) não contam como procedimento.
6. **Atribuição da função (técnico):** procedimentos + vacinas aplicadas (transcrição de caderneta não conta).
7. **População vinculada do ACS:** contada pelas fichas de cadastro individual feitas pelo próprio ACS. Se o município usa outra regra (por exemplo, pessoas da microárea), é preciso ajustar.

Os dados do Data Warehouse do PEC são atualizados no processamento noturno: o arquivo de um dia traz a produção até a véspera.

---

## 5. Como foi validado

- **Sintaxe e colunas:** a consulta foi lida pelo parser oficial do PostgreSQL (libpg_query) e cada tabela e coluna foi conferida contra o mapa do PEC 5.6.1 do repositório [weesrnp/esus-mapeamento-sql](https://github.com/weesrnp/esus-mapeamento-sql). Ela **ainda não rodou num banco do PEC real**: o primeiro mês deve ser comparado com o que já foi lançado à mão.
- **Primeiro teste no PEC real (Novembro/2026, arquivo de 03/12/2026):** a consulta rodou e o arquivo (3.428 linhas) foi lido sem erro. As 21 UBS casaram pelo nome. Ajustes feitos depois do teste: filtro com os CNES das 21 UBS (640 linhas eram de CAPS, CEM, SAMU etc.), CBO 322255 tratado como ACS e 515140 (endemias) fora, e reunião/grupo registrado por várias pessoas da equipe contado uma vez por dia e turno (o teste dava 4 reuniões de equipe por semana para quem tinha lançado 1). Pendências do teste: profissionais do PEC que não estão no sistema ou estão em outra UBS, e as regras 1 e 4 da seção anterior, que deram números diferentes dos lançados à mão.
- **Formato:** um CSV com o mesmo layout, montado com a produção já lançada no sistema (Jul/2025, Jan/2026 e Nov/2026), passou pelo mesmo leitor e casamento da tela de Importação: 2.515 de 2.516 valores caíram na meta e semana certas. O único que não casou é o caso do profissional em duas equipes eMulti.

---

## 6. Variante "igual ao Mapa de relatórios" (`producao_pec_relatorios.sql`)

Mesma forma de rodar e mesmo formato de CSV de `producao_pec.sql`, mas cada número segue o **Mapa de relatórios do PEC** (o passo a passo usado para preencher a planilha à mão). O cabeçalho da consulta lista item por item. O que muda em relação à consulta padrão:

| Profissional | Atividade | Consulta padrão | Variante do Mapa |
|---|---|---|---|
| Médico | Consultas agendadas / demanda espontânea | Pelo tipo, fora do domicílio | Pelo tipo (qualquer local); **CID Z76.0 e Z01 saem da espontânea e entram na agendada** |
| Médico | Visita domiciliar | Atendimento no domicílio + Ficha de Visita + Atendimento Domiciliar | Só atendimento individual com local "Domicílio" |
| Enfermeiro | Consultas | Pelo tipo, fora do domicílio | Pelo tipo; **CIAP A98 sai da espontânea e entra na agendada** |
| Enfermeiro | Procedimento de enfermagem | Ficha de Procedimentos (sem escuta inicial) + procedimentos do atendimento | Ficha de Procedimentos, tudo menos o que tem "atendimento" ou "consulta" no nome |
| Enfermeiro | Visita, grupo, reunião | Sim | Não estão no Mapa: não saem |
| Técnico | Atribuição da função | Procedimentos + vacinas | **Todos** os procedimentos + vacinas |
| Técnico | Visita domiciliar | Fichas de visita e atendimento domiciliar | Procedimentos com "visita" no nome (também contam na Atribuição) |
| ACS | Visita domiciliar | Só desfecho "realizada" | Todos os registros (qualquer desfecho) |
| ACS, médico, técnico, dentista | Reunião de equipe | Tipo 01 | Tipos 01 + 02 + 03 |
| ACS, médico, técnico, dentista | Grupo educativo | Tipos 04 a 06 | Tipos 04 a 07 |
| Dentista | Procedimentos | Odonto + Ficha de Procedimentos, sem códigos 030101… | Só odonto, menos os que têm "consulta" ou "atendimento" no nome |
| eMulti | Educação em saúde + atendimento em grupo | Tipos 04 a 06 | Tipos 04 + 05 |
| ASB | todas | Sim | Não está no Mapa: não sai |
| ACS | População vinculada | Sim | Não está no Mapa: não sai (use a consulta padrão) |

Colunas a mais, só para conferência (o importador não grava): `de_cid_z760_z01` e `de_ciap_a98` (quanto foi tirado da demanda espontânea e posto na agendada, no mês), `relatorio_pec` (qual relatório do PEC abrir) e `item_mapa` (o item do Mapa).

**CID/CIAP que mudam de lado.** Em `params`, `cid_como_planilha = true` (padrão) faz como a planilha: todo atendimento com o código, de qualquer tipo, soma na agendada e subtrai na espontânea. Se um atendimento **já agendado** tiver o código, ele conta duas vezes na agendada e a espontânea pode ficar **negativa**; o importador recusa a linha com valor negativo. Com `false`, só os atendimentos de demanda espontânea com o código mudam de lado (o total de consultas fica igual ao número de atendimentos).

Validada num PostgreSQL 16 com as tabelas do PEC 5.6.1 e dados fictícios (cada regra acima conferida à mão) e lida pelo mesmo leitor da tela Importação. Ainda não rodou num banco do PEC real.
