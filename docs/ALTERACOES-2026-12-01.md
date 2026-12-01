# Alterações de 30/11 a 01/12/2026 — Meta Auditoria

Registro do que foi feito nestas sessões, do que mudou no banco de dados e de onde está cada backup.
Não contém senhas.

## 1. Banco de dados e backups (leia primeiro)

### O que foi feito com o banco em 01/12/2026

1. Rodou-se o script de backup do usuário (`backup.ps1`), que baixa uma cópia consistente do **banco de produção** por SSH e confere integridade (`integrity_check`) e SHA-256.
2. O banco local `data/producao_saude.db` foi **substituído** por essa cópia da produção. Lançamentos e importações de teste do banco local antigo foram descartados.
3. Dos dados do banco local antigo, **só foram mantidos os de contrato e convênio**: tabelas `contracts`, `contract_aditivos`, `contract_apostilamentos` e `contract_termo_referencia` (as demais tabelas de contrato, plano de trabalho, unidades, cargos e profissionais já eram idênticas às da produção). O que o local tinha a mais: valor global R$ 71.309.394,43, vigência 10/07/2025 a 09/07/2026, gestor responsável e termo de referência/apostilamentos revisados.
4. As sessões abertas foram apagadas (`sessoes` vazia). Os 6 usuários e as senhas são os da produção.
5. Ao subir o servidor, as migrações `011_importacoes` e `012_contato_usuario` foram aplicadas (o servidor fez backup automático antes).
6. Verificações: `integrity_check = ok`, 0 violações de chave estrangeira. Contagens: 447 profissionais, 4.057 vínculos mensais, 18.354 metas, 2.612 lançamentos semanais, 302 registros de auditoria.

> **Importante:** o deploy por Git **não envia o banco**. O banco da produção continua o mesmo; ao subir a nova versão, ele recebe só as migrações novas (011 e 012). Os dados de contrato que estão só no local (valor global, vigência, gestor, termo de referência e apostilamentos revisados) **não foram enviados à produção**: precisam ser lançados lá pela tela de Contratos, ou por uma carga própria, se quiser.

### Onde está cada backup

Pasta de backups do script (Área de Trabalho): `C:\Users\othxa\OneDrive\Desktop\Backups Meta Auditoria\`

| Arquivo | O que é |
|---|---|
| `meta-auditoria-2026-12-01_16-09-36.db` | **Backup da produção feito para esta injeção** (16:09). É a fonte do banco local atual. |
| `meta-auditoria-2026-12-01_14-38-10.db` e `..._14-37-45.db` | Backups anteriores da produção, do mesmo dia. |
| `backup-meta-auditoria-2026-12-01.db` | Backup da produção feito à mão no início do dia (14:21). |

Pasta do banco local: `C:\Users\othxa\OneDrive\Desktop\meta-auditoria\data\` (ignorada pelo Git).

| Arquivo | O que é |
|---|---|
| `producao_saude.db` | **Banco local atual** (produção de 01/12 às 16:09 + contratos do local). |
| `producao_saude.db.bak-antes-injecao-producao-2026-12-01` | **Banco local de antes da injeção** (testes, lançamentos e importações de teste, contratos revisados). Para desfazer a injeção, é este. |
| `producao_saude.db.bak-2026-12-01T19-10-26-103Z` | Backup automático do servidor, feito ao aplicar as migrações 011/012 sobre a cópia da produção (hora em UTC). |
| `producao_saude.db.bak-2026-12-01T18-42-00-769Z` e `...T18-30-02-094Z` | Backups automáticos de migrações anteriores (UTC). |
| `producao_saude.db.bak-antes-importacao-pec` | Banco local de antes dos testes de importação do PEC (outra sessão). |
| `producao_saude.db.bak-antes-equipes-2026-12-01` | Antes da mudança de equipes. |
| `producao_saude.db.bak-antes-contrato-2026-12-01` | Antes da atualização dos dados do contrato. |
| `producao_saude.db.bak-2026-11-30T17-17-28-995Z` | Backup mais antigo (30/11). |
| `senha-operador-local.txt` | **Obsoleto**: era a senha do operador de teste do banco local antigo. Não vale mais. |
| `backup/`, `migracao/`, `backup-producao.sh` | Pastas e script de backup/migração anteriores. |

Script de backup: `C:\Users\othxa\AppData\Local\MetaAuditoriaBackup\backup.ps1` (atalho "Backup Meta Auditoria" na Área de Trabalho). Histórico: `...\MetaAuditoriaBackup\historico.log`. Guarda os 30 backups mais recentes.

### Como restaurar o banco local

Com o servidor parado, copie o arquivo desejado por cima de `data/producao_saude.db` e apague `producao_saude.db-wal` e `producao_saude.db-shm`, se existirem.

## 2. Mudanças no sistema

### Menu, conta e acesso
- Menu lateral sem categorias; "Administração" virou "Admin".
- Menu da conta só com **Alterar senha**, **Configurações da conta** e **Sair**.
- Página **Configurações da conta**: nome, e-mail e telefone de contato; botão "Vincular conta Google" (login com Google ainda não configurado).
- **Alterar senha** gera uma senha temporária forte, com botão de copiar; no próximo login, a pessoa é obrigada a trocá-la.
- **Botão de olho** (mostrar/ocultar) em todos os campos de senha.
- **Removido o sino de notificação** do cabeçalho; as inconsistências ficam no item do menu.

### Permissões
- Nova permissão **"Importar produção"**: só Operador e Auditor.
- **Acompanhamento** só lança produção, um valor por vez, e gera relatórios (PDF/CSV).
- **Ajustar meta**: Operador e Auditor (não aparece para Acompanhamento).

### Admin
- Abas: Visão geral, Usuários, Acessos ativos, Perfis e permissões, Dados e backup, Histórico.
- Exportação do banco em CSV/ZIP, inteira ou por seleção de tabelas; backup e verificação de integridade.
- Acessos ativos compactos, com "encerrar todas as outras"; cartões de usuário menores, com filtros.

### Importação de produção
- Reconhece **arquivo já importado** (impressão digital do conteúdo, independente de nome e ordem) e guarda o histórico de importações.
- Paginação numerada (10 metas e 25 linhas por página).
- Valores como "0,88" viram 88; zeros à esquerda são normalizados.

### Lançamento de produção
- O valor é gravado ao sair do campo ou apertar Enter.
- Alterar um valor já preenchido pede confirmação ("você está alterando o dado X para Y") e gera registro de **auditoria** (`ALTERACAO_PRODUCAO`).

### Acompanhamento
- Botões de ação (Vincular, Exportar, Unidades, Equipes, Cargos) centralizados entre os dois blocos.
- Mini gráficos removidos das etiquetas de situação.
- Novo botão **Legenda da meta** em cada meta: explica a origem (plano de trabalho, página do documento, observações), o cálculo da meta mensal, a divisão e a conta de cada semana, e o que cada campo do bloco significa. Aparece para todos os perfis.

### Visão geral
- Refeita: filtros de mês, unidade, profissional (e contrato, se houver mais de um); quatro números (cumprimento, meta, produzido, falta); lista de unidades que cumpriram/não cumpriram, com o que falta por profissional e atividade; um gráfico mensal.
- Cálculo: o excedente de uma meta **não compensa** a falta de outra (`src/domain/cumprimento.ts`).

### Contratos
- Bloco verde de resumo com os quatro indicadores alinhados.

## 3. Regra de cálculo das metas (referência)

- Meta mensal = referência semanal × 4 (ou o próprio valor, se mensal).
- Meta de cada semana = saldo restante ÷ semanas restantes, arredondado para cima. O que foi produzido é descontado do saldo; **campo em branco** supõe que a meta da semana será cumprida; **0** repassa o saldo às semanas seguintes.
- Resultado do mês: soma das semanas comparada com a meta mensal (igual ou maior = Atingida; menor, com o mês encerrado = Não atingida; antes disso, Em andamento).
- Código: `src/domain/redistribution.ts`, `src/domain/situacao.ts`.

## 4. Deploy

- O repositório tem `Dockerfile` e `docker-compose.yml`; o banco fica no volume `dados` (`/app/data`). O deploy não mexe nesse volume.
- Ao iniciar a nova versão, o servidor aplica as migrações pendentes (011 e 012) e faz backup automático do banco antes.
- Se o deploy for automático por GitHub, ele dispara quando a `main` recebe o merge. Depois do deploy, confira na produção: login, Visão geral e Acompanhamento.

## 5. Testes

- `npm run lint` e `npm run build` passam.
- `npm test`: 131 de 133. Falham `auth.test.ts` e `vinculos.test.ts` por erro de limpeza de pasta temporária no Windows (EPERM), sem relação com o código.
