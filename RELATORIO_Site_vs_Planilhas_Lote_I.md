# Relatório — Site (Meta Auditoria) × Planilhas Google do Lote I (Contrato 69/2025)

> **Método e limite da análise.** O link do Codespace (`...app.github.dev`) pede login do GitHub e não pôde ser aberto a partir desta sessão. A comparação foi feita **lendo o código da branch** (`server.ts`, `src/domain`, `src/server`, `src/components`), não clicando na tela ao vivo. Itens marcados com **(validar)** devem ser conferidos na tela.
> Comparação apenas de **funções**, não de estilo ou aparência. Fonte das planilhas: `CONTEXTO_Lote_I_Contrato_69-2025_v3.md`.

## 1. Resumo

O site já cobre bem o **núcleo de cálculo e controle**: redistribuição semanal, população do ACS, metas de equipe, plano de trabalho com duas versões (original e aditivo), competências, auditoria, login e perfis, importação e exportação XLSX. Em vários pontos, como auditoria, travas de mês encerrado e diagnóstico de inconsistências, ele vai **além** das planilhas.

Onde o site **não faz o mesmo que as planilhas** é na **operação do dia a dia**: ajustar as semanas do mês, mudar cargo ou unidade de uma pessoa mantendo a produção, copiar pessoas entre meses com simulação, criar atividade ou cargo e levar a tabela de metas para vários meses. Também faltam campos do cadastro (microárea, fonte) e a tratativa de atividades sem meta, como a "Ação intersetorial" das eMulti.

## 2. Quadro comparativo

Legenda: ✅ equivalente · 🟡 parcial · ❌ não existe · ➕ o site faz a mais

| # | Função da planilha | Site | Situação | Observação |
|---|---|---|---|---|
| 1 | Uma planilha por mês, com mês em `Metas do Plano!B6` | Competências (`competencias`), estados `em_preparacao`/`aberta`/`encerrada` | ✅ ➕ | O site também tem estado "encerrada" com trava e reabertura justificada. |
| 2 | Metas do contrato (jul/25–jun/26) e do aditivo (a partir de jul/26), sem misturar | `meta_modelos` + `modeloParaCompetencia`; aditivo vale de 10/07/2026 | ✅ | Regra automática, sem depender de planilha separada. |
| 3 | Cadastro de pessoas: nome, cargo, equipe, carga horária (colunas A–D) | Profissionais + vínculos mensais (cargo, equipe, unidade, carga horária) | ✅ | |
| 4 | Microárea e pessoas (K–L) e coluna **Fonte** (M) | Não há campos equivalentes no cadastro | ❌ | `fonte_pagina` existe só nas metas do plano, não no vínculo. |
| 5 | Produção semanal por atividade (G/I/K/M) | Grade de 4 semanas com Meta S1–S4 / Prod S1–S4 (`/api/producao/batch`) | ✅ | |
| 6 | **Rótulos das semanas por mês** (F/H/J/L, `SEMANAS_MES`), ajustáveis | Semanas **fixas**: 1–7, 8–14, 15–21, 22–fim (`getMonthPeriods`) | 🟡 | A planilha permite ajustar as datas de cada semana ("Ajustar o mês DESTA planilha"). O site não. **(validar)** se algum mês do contrato usa semanas diferentes do calendário fixo. |
| 7 | Meta semanal calculada a partir da meta mensal e da carga horária | `calculateRedistribution` (teto do saldo ÷ semanas restantes) | ✅ | Confirmar com a equipe que a regra das planilhas é a mesma (as fórmulas E–J não estão no contexto). |
| 8 | Falta cumprir / excedente / % cumprimento | Calculados por atividade e por mês | ✅ | |
| 9 | Meta por **cargo × atividade × carga horária** (`M_CARGO`, `M_ATIV`, `M_META`, `M_CH`) | `selecionarItensDoModelo` (cargo + carga horária + serviço da unidade) | ✅ | |
| 10 | Atividade **sem meta** (ex.: "Ação intersetorial" das eMulti) | Atividade "sem quota" existe no modelo; **(validar)** se aparece para todos os profissionais eMulti | 🟡 | Na planilha ela aparece para todos, sem meta. |
| 11 | Meta de equipe contada uma vez (eMulti) | Natureza `equipe`, registrada uma vez por equipe | ✅ | |
| 12 | Aba **Pessoas**: busca enquanto digita | Busca por texto e filtros de lote, unidade, cargo e equipe | ✅ | |
| 13 | Incluir pessoa | `POST /api/vinculos` (gera as metas do vínculo) | ✅ | |
| 14 | **Alterar pessoa, inclusive cargo e unidade, mantendo a produção** | `PUT /api/vinculos/:id` existe | 🟡 | **(validar)** se, ao trocar o cargo, as metas são regeradas e a produção já lançada é preservada. |
| 15 | Remover pessoa | `DELETE /api/vinculos/:id` com diálogo de impacto em cascata | ✅ ➕ | |
| 16 | **Criar a planilha do mês seguinte (cópia)** | `POST /competencias/:id/copiar` (copia vínculos, população sugerida e metas; **não** copia produção) | ✅ | Regera as metas se a versão do plano mudar (Jun→Jul/2026). |
| 17 | **Ajustar mês e semanas da planilha atual** | Não existe | ❌ | Mesmo ponto da linha 6. |
| 18 | **Copiar pessoas de outra planilha com simulação antes** | A cópia é feita de uma competência inteira, **sem simulação** e sem escolher pessoas | ❌ | Falta a prévia do que será copiado. |
| 19 | **Criar atividade ou cargo** | Cargos: sim (`POST /api/cargos`). Atividades: pelas metas do plano, em Contratos | 🟡 | Funciona, mas em outra tela e atrelado ao plano. Na planilha é uma ação do painel. |
| 20 | **Levar a tabela de metas para outras planilhas** | Metas ficam no modelo do contrato e valem para todos os meses da versão | ✅ ➕ | Aqui o site é melhor: não há planilhas para sincronizar. |
| 21 | **Verificar planilha** (conferência de estrutura) | Diagnóstico de inconsistências (`/api/inconsistencias`, `InconsistenciasView`) | ✅ ➕ | Cobre vínculos, profissionais, metas, equipes, cargos e contratos. |
| 22 | Atualizar painel / cache | Não se aplica | ✅ | O site lê direto do banco. |
| 23 | Acesso por Editor compartilhado | Login com perfis `dev` e `padrao` | ✅ ➕ | Sem a limitação de contas Google e navegador. |
| 24 | Importar produção de arquivo | Importação XLSX/CSV com prévia, validação e idempotência | ➕ | A planilha não tem. |
| 25 | Exportar | XLSX, CSV, PDF e modelo | ➕ | |
| 26 | Auditoria de alterações | `audit_logs` com autor, antes/depois e justificativa | ➕ | A planilha só tem o histórico do Google. |
| 27 | Histórico de 10 planilhas (jul/25–mar/26 e nov/26) | Competências existentes no banco | **(validar)** | Conferir se os meses de 2025 e jan–mar/2026 estão carregados e batem com as planilhas. |
| 28 | Quadro por unidade (21 UBS + eMulti Sul/Oeste/Centro) | Lote → unidade → equipe, com serviço do plano (APS/EMULTI) | ✅ | |

## 3. Diferenças que mais importam

1. **Semanas do mês (linhas 6 e 17).** É a maior diferença de comportamento. Se as planilhas usam datas de semana diferentes do calendário fixo do site, a meta semanal e a produção ficam em semanas diferentes.
2. **Copiar com simulação (linha 18).** A planilha deixa ver o que será copiado antes de gravar. O site copia o mês inteiro direto.
3. **Troca de cargo ou unidade preservando a produção (linha 14).** Na planilha isso é garantido. No site precisa ser testado.
4. **Atividade sem meta nas eMulti (linha 10).** Precisa aparecer para todos, sem cobrar meta.
5. **Campos de cadastro (linha 4).** Microárea e fonte do dado não existem no vínculo.

## 4. Plano de adaptação (só funções)

### Fase 0 — Validação com os dados reais (1–2 dias)
- Abrir o site logado e conferir, para **jan, fev, mar e nov/2026** e para **jul/2025**, se o total de pessoas por unidade e as metas batem com as planilhas. Em nov/2026 há 17 pessoas nas eMulti contra 26 nos outros meses, o que precisa ser confirmado com o quadro real.
- Conferir as linhas **10 e 14** do quadro (ação intersetorial e troca de cargo) na tela.
- Levantar quais meses das planilhas têm semanas diferentes do calendário fixo.

### Fase 1 — Semanas ajustáveis por competência (prioridade alta)
- Criar a tabela `competencia_semanas` (competência, semana 1–4, data início, data fim, rótulo). Ela vem preenchida com o calendário atual.
- Trocar `getMonthPeriods` para ler essa tabela quando existir.
- Tela em Competências: **"Ajustar mês e semanas"**, com auditoria e bloqueio se a competência estiver encerrada.
- O cálculo da redistribuição **não muda**; só os rótulos e datas.

### Fase 2 — Cadastro de pessoas no padrão da planilha (prioridade alta)
- Garantir e testar a **troca de cargo e unidade preservando a produção**. Metas já lançadas ficam; metas novas do cargo são geradas; metas que deixam de existir são sinalizadas, não apagadas.
- Acrescentar ao vínculo os campos **microárea**, **pessoas** e **fonte**.
- Mostrar a atividade "sem meta" para todos os profissionais eMulti.

### Fase 3 — Copiar pessoas com simulação (prioridade média)
- Novo endpoint de **simulação** (`/api/competencias/:id/copiar/simular`) que devolve o que seria criado, ignorado ou duplicado, sem gravar.
- Tela com lista e caixas de seleção por pessoa ou unidade. O botão "Copiar" só grava o que foi marcado.
- Manter a regra atual: nunca copiar produção.

### Fase 4 — Atividades e cargos no mesmo fluxo (prioridade média)
- Atalho "Nova atividade / Novo cargo" dentro da tela de Acompanhamento ou Cadastros, gravando no modelo de metas da versão da competência, com aviso de que afeta todos os meses daquela versão.

### Fase 5 — Conferência e validação (contínua)
- Acrescentar ao diagnóstico as conferências que o "Verificar planilha" faz e o site ainda não: semanas sem datas, vínculo sem cargo, atividade sem meta onde deveria haver.
- Testes automatizados para as fases 1 a 3, no padrão de `src/domain/*.test.ts`.

### O que **não** precisa fazer
- Cache, "Atualizar painel", listras alternadas e script em cada planilha: eram contornos de lentidão e não se aplicam ao site.
- Sincronizar a tabela de metas entre meses: o modelo do contrato já resolve isso.

## 5. Ordem sugerida

| Ordem | Entrega | Esforço |
|---|---|---|
| 1 | Fase 0 (validação com dados reais) | pequeno |
| 2 | Fase 1 (semanas ajustáveis) | médio |
| 3 | Fase 2 (troca de cargo/unidade e campos do cadastro) | médio |
| 4 | Fase 3 (cópia com simulação) | médio |
| 5 | Fases 4 e 5 | pequeno a médio |

## 6. Pontos para você confirmar

- As fórmulas das colunas E–J do cabeçalho das planilhas (meta semanal, falta cumprir, %) seguem a mesma regra do site? Elas não estão no arquivo de contexto.
- As semanas das planilhas seguem o calendário fixo de 7 dias, ou têm datas próprias por mês?
- Os meses de 2025 e jan–mar/2026 devem ser carregados no site agora, ou só a partir de nov/2026?

## 7. Achados com o site no ar (verificação posterior)

Depois que a porta ficou pública, acessei a API do Codespace logado como `dev` e comparei com o código. O site responde, mas **está rodando só com dados de demonstração**, não com o Contrato 69/2025 real.

| Verificação | O que o site mostra | O que deveria mostrar |
|---|---|---|
| Competências | Só Jan/2026 (aberta) e Fev/2026 (em preparação) | Jul/2025 a Mar/2026 e Nov/2026, como nas planilhas |
| Pessoas | 8 profissionais, 9 vínculos | Lote I completo (21 UBS + eMulti Sul/Oeste/Centro) |
| Unidades / equipes | 8 unidades e 6 equipes de exemplo (UBS Centro, UPA Maranduba 24h…) | As 21 UBS e as eMulti reais |
| Plano de trabalho | 1 versão (`modelo-base-2026`), 15 metas de exemplo, sem aditivo, sem metas qualitativas nem indicadores | Contrato original + 1º Aditivo (a partir de jul/2026) |
| Diagnóstico | 9 inconsistências, 6 críticas (equipes sem médico/enfermeiro, vínculo sem meta, contrato "vigência expirada") | Quase nenhuma, com dados reais |

**Causa provável (confirmada no código).** O arquivo `src/server/seeds/aplicarContratoReal.ts` carrega os dados reais, mas **nada o chama**: `db.ts` executa só `seedInitialData()` (a demonstração). A chamada se perdeu nas junções de branches. As correções recentes (`0780d66` e `387cab0`) mexeram no `db.ts` mas não religaram a carga.

**Correção proposta (antes da Fase 0).** Chamar `aplicarContratoReal` depois de criar o esquema em `db.ts` e conferir o registro `003_contrato_69_2025_real` em `schema_migrations`. Em seguida, recriar o banco do Codespace (ou deixar a carga remover a demonstração pelos ids conhecidos) e refazer a validação. Só depois disso a comparação linha a linha com as planilhas faz sentido.

Itens "(validar)" da seção 2 que ficam pendentes até a carga real: 10, 14, 27 e 28.
