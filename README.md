# Sistema de Gestão e Metas de Saúde — Prefeitura Municipal de Ubatuba
### Secretaria Municipal de Saúde (SMS Ubatuba) • Contrato nº 69/2025 (Santa Casa de Misericórdia Irmandade Senhor dos Passos de Ubatuba)

Sistema web full-stack desenvolvido para acompanhar e gerenciar a produção e as metas dos profissionais da rede municipal de saúde de Ubatuba por contrato, lote, unidade, equipe, cargo, profissional e competência mensal, com redistribuição semanal automática de saldos e controle de auditoria.

---

## 1. Principais Recursos e Regras de Negócio

### Navegação e Lançamento Semanal (N semanas)
O fluxo é **contrato → lote → acompanhamento**, com menu lateral fixo (gaveta no celular). O contrato e o lote escolhidos ficam salvos no navegador.

As semanas são **editáveis por competência** (tabela `competencia_semanas`): o número de semanas é variável (N). O pré-preenchimento segue o calendário real (incluindo anos bissextos):
- **Semana 1:** dias 1 a 7
- **Semana 2:** dias 8 a 14
- **Semana 3:** dias 15 a 21
- **Semana 4:** dia 22 até o último dia do mês (28, 29, 30 ou 31)

Na **Nova competência** (4 passos: mês → profissionais importados da competência anterior → semanas → confirmação) o usuário cria, remove e edita o período de cada semana (datas dentro do mês, em ordem, sem sobreposição). A competência nasce com os profissionais e metas ativas da anterior e a **produção zerada**. Depois de criada, o botão **Semanas** edita os períodos; semana com produção lançada não pode ser removida e a produção acompanha a renumeração. A meta mensal de itens semanais continua sendo a referência × 4.

### Algoritmo de Redistribuição Automática de Saldos
Implementado de forma pura e centralizada em `src/domain/redistribution.ts`:
```text
saldoProjetado = metaMensal

para i de 1 até N:   # N = semanas da competência
    periodosRestantes = N - i + 1
    metaProjetada[i] = teto(max(saldoProjetado, 0) / periodosRestantes)

    se producao[i] foi informada (inclusive quando for zero):
        saldoProjetado -= producao[i]
    senão:
        saldoProjetado -= metaProjetada[i]
```
- **Produção Mensal:** Soma apenas das produções efetivamente informadas.
- **Falta Cumprir:** `max(metaMensal - producaoMensal, 0)`.
- **Excedente:** Apresentado explicitamente quando a produção supera a meta pactuada.
- Semanas vazias são tratadas como **não informadas**, e não como produção zero confirmada.

### População Vinculada dos ACS (Agentes Comunitários de Saúde)
- Exibida com destaque **acima do nome do ACS** no quadro de acompanhamento.
- Valor numérico inteiro não negativo armazenado por mês e lotação.
- **Vazio significa não informado**; não é convertido em zero.
- Alterar a população em um mês não afeta competências anteriores nem gera rateios automáticos indevidos.

### Cargos, metas e cadastro da rede (sem equipes)
- **Equipes (composição por competência):** uma unidade pode ter várias equipes (ex.: UBS Cícero Gomes com "Cícero Gomes" e "Sumaré"). Em **Acompanhamento › Equipes** cria-se/edita-se/exclui-se a equipe e, em **Profissionais**, escolhe-se quem a compõe. A composição vale por competência (usa o vínculo mensal, `vinculos_mensais.team_id`; a cópia de competência leva a equipe) e cada profissional fica em **uma** equipe por competência (a API responde 409 se tentar duas). Excluir a equipe devolve os vínculos para "Geral da unidade". A equipe é só agrupamento: as metas continuam individuais.
- **Metas de equipe foram removidas.** Metas que eram de equipe (ex.: reunião mensal eMulti) viraram **metas individuais** dos cargos do serviço; as metas de equipe antigas ficam **arquivadas** com a produção preservada.
- O cadastro da rede vive dentro do Acompanhamento do lote: **Unidades**, **Cargos** (com a lista "Metas do cargo") e **+ Profissional**.
- **CNES da unidade é obrigatório** (7 dígitos; menos dígitos são completados com zeros). A API recusa CNES ausente/inválido (400) e repetido em outra unidade ativa (409). Unidades antigas sem CNES aparecem como "CNES pendente" e só salvam com o CNES preenchido. Na importação de produção, a unidade casa pelo CNES quando o arquivo e o cadastro têm; sem CNES no cadastro, casa pelo nome e a revisão avisa.
- **Metas do cargo:** o cargo carrega as metas do plano de trabalho que estiverem ligadas a ele (`cargo_metas`), ainda filtradas por serviço da unidade e carga horária, mais as **metas fora do contrato** (`metas_avulsas`, por cargo e lote, com o selo "fora do contrato"). "Aplicar alterações" mostra antes o impacto (quantos profissionais ganham ou perdem cada meta) nas competências abertas.
- Incluir profissional ou trocar o cargo mostra as metas que serão carregadas; metas que deixam de valer são **arquivadas, nunca apagadas**.
- Os profissionais ficam ordenados por cargo e, dentro dele, por ordem de inclusão (novos entram abaixo do último do mesmo cargo).
- Profissionais com múltiplos vínculos (ex.: 20h na UBS e 20h no CEM) possuem acompanhamentos independentes.

### Dados do Contrato 69/2025 e versões do Plano de Trabalho
O sistema nasce com os **dados reais** do Contrato nº 69/2025 (Processo 10429/2025), sem unidades, profissionais ou produção de demonstração:
- **Origem:** transcrição fiel (`src/server/seeds/contrato69_2025.ts` e `contrato69_2025_plano.ts`) da planilha de metas do plano de trabalho, feita a partir do Processo 10429/2025 (PDF p. 309–333, contrato original) e do Aditivo do 69/2025 (PDF p. 167–202). Valores como impressos; nada é recalculado ou inventado, e cada meta guarda a página-fonte.
- **Duas versões de metas:** `Contrato original` e `1º Aditivo`. **O aditivo vale a partir de 10/07/2026**; como a competência é mensal, **Julho/2026 é a primeira competência com as metas do aditivo** (Junho/2026 e anteriores usam o contrato original). A regra está em `src/domain/planoTrabalho.ts` (`ADITIVO_01_INICIO` e `modeloParaCompetencia`). Ao criar uma competência, a versão correta é gravada automaticamente; ao copiar Junho para Julho, as metas são **regeradas** pelo modelo do destino.
- **Metas por cargo, carga horária e serviço:** o vínculo recebe só as metas do seu cargo, da sua carga horária e do **serviço do plano** da unidade (campo "Serviço do plano de trabalho" no cadastro de unidades; unidades do serviço eMulti recebem as metas de eMulti). Metas por estabelecimento do Lote 3 (UPA, PA, Sentinela, Farmácia 24h, SAMU) ficam cadastradas e visíveis no plano, mas não geram lançamento por vínculo.
- **Campos "A confirmar":** valores, vigência, gestor, data de assinatura e número/prazo final do aditivo não foram lidos dos PDFs (digitalizações). Ficam em branco, marcados como pendentes, para preenchimento pela tela de Contratos.
- **Carga única:** `src/server/seeds/aplicarContratoReal.ts`, registrada em `schema_migrations` (`003_contrato_69_2025_real`). Em bancos antigos, remove somente os ids da demonstração antiga (nunca o que o usuário cadastrou) e registra a remoção na auditoria. Espelho PostgreSQL: `migrations/003_plano_trabalho_real.sql`.

### Competências e produção já preenchidas nas planilhas (Lote I)
Na primeira subida do servidor, `src/server/seeds/cargasIniciais.ts` aplica (uma única vez, registrado em `schema_migrations`):
- `003_contrato_69_2025_real` — contrato e plano de trabalho reais (versões original e 1º aditivo; carregado por `initDatabase`);
- `004_planilhas_lote1_jul2025_nov2026` — cria as competências **Jul/2025 a Mar/2026 e Nov/2026** (estado `aberta`) com as 24 unidades (21 UBS + 3 eMulti), profissionais, vínculos (ordem alfabética), semanas padrão e a **produção semanal** das planilhas "LOTE I · Contrato 69/2025 · Metas <mês>". Os dados estão em `src/server/seeds/planilhas/lote1_jul2025_nov2026.json`; as metas são geradas pelo plano de trabalho (não vêm da planilha).
- Toda a produção das planilhas é gravada (inclusive zeros). Quando o plano não tem linha para o vínculo, a meta do vínculo é criada com a "meta do mês" da planilha e uma justificativa: dentista de 5 h (carga horária sem modelo) (a "Reunião por equipe" da eMulti é meta individual e é lançada por pessoa, como na planilha). Abril a Outubro/2026 (sem planilha) são criadas vazias; Julho em diante usam as metas do aditivo. Competência que já tenha vínculos não é alterada.

### Gestão de Competências e Cópia entre Meses
- Estados: `em_preparacao`, `aberta`, `encerrada`.
- **Cópia de Configuração:** Transfere cadastros, lotações e metas, sugerindo a população dos ACS para confirmação. **Nunca copia produção lançada nem saldo não cumprido do mês anterior.**
- Reabertura de mês encerrado é restrita ao **Operador** e exige registro obrigatório de justificativa para auditoria.

### Importação e Exportação
- Importação XLSX/CSV com prévia, mapeamento e validação linha a linha (colunas de produção `S1..Sn`, conforme as semanas da competência).
- Revisão por meta antes de gravar (lançado × arquivo × resultado), com apontamentos automáticos, aprovação item a item, comparativo em XLSX e quatro ações: manter, preencher só vazias, somar ou substituir.
- Nada é gravado sem aprovação. Reimportar o mesmo arquivo não duplica produção, **exceto na ação "Somar"**.
- Cada importação gravada guarda uma impressão digital do conteúdo; enviar o mesmo arquivo de novo (mesmo renomeado) gera um alerta crítico. Só são reconhecidas importações feitas a partir desta versão.
- Exportação oficial em XLSX e download de modelo padronizado.
- **Exportar produção** (botão no Acompanhamento): filtra por competências, semanas, unidades e profissionais e gera **PDF** com a identidade visual do sistema ou **CSV**. Com semanas escolhidas, metas e totais valem só para elas. Fontes TTF e logos PNG ficam em `src/server/assets/` (o pdfkit não lê woff2/SVG).

---

## 2. Estrutura do Projeto

```
├── data/
│   └── producao_saude.db          # Banco de dados SQLite persistente em WAL mode
├── migrations/
│   ├── 001_initial_schema.sql     # Migração oficial para PostgreSQL em produção
│   ├── 003_plano_trabalho_real.sql # Plano de trabalho real (versões, qualitativas, indicadores)
│   └── 004_reestruturacao.sql     # Espelho Postgres das migrações 004–009 (perfis, semanas, metas, sem equipes)
├── src/
│   ├── domain/
│   │   ├── redistribution.ts      # Serviço puro de cálculo e redistribuição semanal
│   │   ├── redistribution.test.ts # Testes unitários dos critérios 1 a 9
│   │   └── business_rules.test.ts # Testes unitários das regras de negócio
│   ├── server/
│   │   ├── db.ts                  # Esquema relacional e índices
│   │   ├── migracoes.ts           # Migrações numeradas (004–009), com backup antes da primeira pendente
│   │   ├── permissoesRotas.ts     # Guarda central de permissões por rota
│   │   └── seeds/                 # Dados reais do Contrato 69/2025 e carga idempotente
│   ├── components/
│   │   ├── Header.tsx             # Cabeçalho institucional, tema e conta (menu lateral em ui/Sidebar.tsx)
│   │   ├── AcompanhamentoView.tsx # Grade de 15 colunas, cards mobile e colagem Excel
│   │   ├── DashboardView.tsx      # Indicadores consolidados e gráficos
│   │   ├── NovaCompetenciaModal.tsx # Nova competência em 4 passos (semanas editáveis)
│   │   ├── ProfissionalModal.tsx  # Inclusão/edição de profissional no lote
│   │   ├── MetasDoCargoModal.tsx  # Metas do cargo e metas fora do contrato
│   │   ├── ExportarProducaoModal.tsx # Exportação filtrada em PDF/CSV
│   │   ├── ImportacaoView.tsx     # Importador (CSV do PEC e planilha) com prévia
│   │   ├── AuditoriaView.tsx      # Trilha de auditoria completa
│   │   └── AjusteMetaModal.tsx    # Modal de ajuste autorizado de metas com justificativa
│   ├── services/
│   │   └── api.ts                 # Cliente de integração com o backend
│   ├── types/
│   │   └── index.ts               # Tipos TypeScript do domínio
│   ├── App.tsx                    # Componente raiz da aplicação
│   └── main.tsx                   # Ponto de entrada React
├── docker-compose.yml             # Orquestração para ambiente de produção com PostgreSQL
├── server.ts                      # Servidor Express full-stack com API e Vite dev
└── package.json
```

---

## 3. Instruções de Execução

### Execução em Desenvolvimento (Local / Sandbox)
```bash
# Instalar dependências
npm install

# Executar testes unitários
npx --yes tsx --test src/domain/redistribution.test.ts src/domain/business_rules.test.ts

# Iniciar servidor full-stack (porta 3000)
npm run dev
```

### Execução com Docker e PostgreSQL
```bash
docker-compose up --build
```
A aplicação iniciará na porta 3000 conectada ao PostgreSQL executando as migrações em `migrations/001_initial_schema.sql`.

---

## 4. Testes Automatizados Executados
Os testes automatizados cobrem todos os 20 critérios de aceite:
1. `Meta semanal 40 gera meta mensal 160 e projeção inicial 40/40/40/40` -> OK
2. `Produção S1 = 15 gera projeções 49/48/48 e saldo 145` -> OK
3. `Produção S1 = 15 e S2 = 0 geram projeções S3 = 73 e S4 = 72` -> OK
4. `Meta mensal 80 permanece 80 e começa em 20/20/20/20` -> OK
5. `Na meta mensal 80, S1 = 0 gera 27/27/26` -> OK
6. `Excesso de produção não gera metas ou saldos negativos` -> OK
7. `Semana vazia não é tratada como zero confirmado nem como meta realizada` -> OK
8. `Meta zero ou ausente não causa divisão por zero` -> OK
9. `Metas coletivas (eMulti) viram metas individuais ligadas aos cargos do serviço` -> OK
10. `População vazia (null) e zero (0) preservadas distintamente` -> OK
11. `Cópia de competência não copia produção nem saldos pendentes` -> OK
12. `Profissionais com múltiplos vínculos identificados sem replicação indevida` -> OK


## Meta Auditoria: login, perfis e design system

**Login.** O acesso exige usuário e senha; a sessão fica no servidor (cookie `ma_sessao`, httpOnly, 12 h deslizantes) e o token é gravado apenas como hash. Após 5 falhas a conta bloqueia por 15 min.

**Perfis.** Operador (antigo `dev`), Auditor e Acompanhamento (antigo `padrao`). As rotas `/api/admin/*` exigem a permissão `admin.usuarios` (só o Operador). Detalhes e a matriz abaixo.

**Variáveis de ambiente** (veja `.env.example`): `OPERADOR_LOGIN`, `OPERADOR_NOME`, `OPERADOR_PASSWORD` (as antigas `DEV_*` ainda são aceitas). O Operador é criado na primeira execução se não houver nenhum; sem `OPERADOR_PASSWORD` uma senha aleatória é impressa uma vez no console e a troca é obrigatória no primeiro acesso. Perfis: **Operador** (tudo, inclusive Administração e contratos), **Auditor** (cadastros da rede, competências, ajuste de metas) e **Acompanhamento** (consulta, produção, importação e exportação). A matriz fica em `src/domain/permissoes.ts` e é aplicada no servidor (`src/server/permissoesRotas.ts`; mutação sem regra é negada). O Operador troca o perfil de um usuário em Administração.

**Design system.** Cores e fontes em `src/styles/theme.css` (tema claro em `:root`, escuro em `.dark`), mapeados para utilitários Tailwind em `src/index.css` (`bg-surface`, `text-ink`, `text-heading-1`…). Componentes em `src/ui/`; fontes em `public/fonts`, logos em `public/brand`.

**Matriz de permissões** (`src/domain/permissoes.ts`):

| Ação | Operador | Auditor | Acompanhamento |
|---|---|---|---|
| Ver tudo, exportar | ✔ | ✔ | ✔ |
| Lançar produção e população ACS; importar produção | ✔ | ✔ | ✔ |
| Unidades, profissionais, vínculos, cargos, metas do cargo, exclusões | ✔ | ✔ | ✘ |
| Criar competência, editar semanas, abrir/encerrar, ajustar meta mensal | ✔ | ✔ | ✘ |
| Reabrir competência encerrada | ✔ | ✘ | ✘ |
| Contratos, aditivos, apostilamentos, TR, plano de trabalho | ✔ | ✘ | ✘ |
| Administração (usuários, perfis, sessões, auditoria, dados) | ✔ | ✘ | ✘ |

**Migrações.** `src/server/migracoes.ts` aplica as migrações numeradas em transação (com `foreign_key_check`) e grava cada uma em `schema_migrations`; antes da primeira pendente é feita uma cópia `data/producao_saude.db.bak-<data>`. Na 004 os usuários `padrao` viram Acompanhamento (menor privilégio) e têm as sessões encerradas.

**Testes.** `npm run lint` e `npm test` (domínio, migrações, permissões por rota, metas do cargo e exportação).
