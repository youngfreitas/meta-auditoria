# Meta Auditoria — contexto para sessões de trabalho

Sistema web full-stack de **gestão e metas de produção da saúde** da Prefeitura de Ubatuba (SMS),
**Contrato nº 69/2025** (Santa Casa de Misericórdia de Ubatuba, Processo 10429/2025). Acompanha produção
semanal por contrato → lote → unidade → equipe → cargo → profissional → competência mensal, com
redistribuição automática de saldos e trilha de auditoria. O README.md tem as regras de negócio completas:
leia antes de mexer em cálculo, metas, importação ou competências.

## Stack
- Frontend: React + Vite + Tailwind (`src/components`, `src/pages`, `src/ui`).
- Backend: Express em `server.ts`, rodando com `tsx`. Banco **SQLite** (better-sqlite3, WAL) em `data/producao_saude.db`.
- Regras puras e testáveis em `src/domain/` (ex.: `redistribution.ts`, `planoTrabalho.ts`). Servidor em `src/server/`.
- Migrações numeradas em `src/server/migracoes.ts` (fazem backup automático antes da primeira pendente).
- Comandos: `npm run dev` (porta 3000), `npm test`, `npm run lint` (tsc). Se `npm ci` falhar por peer deps, use `--legacy-peer-deps`.

## Produção
- Deploy no **Coolify** (`coolify.genesetech.com`), app `meta-auditoria`, uuid `6ytt5kma5ztovmpzdn6exuq6`,
  domínio `metaauditoria.genesetech.com`. Faz build do `Dockerfile` a partir da branch **`main`**.
- O banco fica no volume persistente montado em `/app/data`. **Deploy por Git não envia o banco**: ele só recebe as migrações novas.
- Dados de contrato (valor global, vigência, gestor, termo de referência) que existirem só em bancos locais
  não vão para a produção; são lançados pela tela de Contratos.
- O servidor Coolify está em **UTC**: horários de cron precisam somar 3 h ao horário de Brasília.
- A API do Coolify é acessível sem chave neste ambiente (o proxy injeta a autenticação). Não há como executar
  comandos dentro do container por ela; use Scheduled Tasks ou o terminal do Coolify.

## Backup automático (feito em 07/12/2026)
- Script `scripts/backup-drive.mjs`: cópia consistente via API de backup do SQLite, `integrity_check`, gzip,
  envio à pasta do Google Drive e retenção de 30 dias. `BACKUP_DRY_RUN=1` testa sem enviar.
- Agendado como Scheduled Task do Coolify "Backup do banco no Drive", cron `0 3 * * *` (= 00:00 de Brasília).
- Variáveis de ambiente no Coolify: `GDRIVE_FOLDER_ID`, `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN`
  (OAuth do usuário, app publicado em Produção para o refresh token não expirar). Guia completo: `docs/BACKUP-DRIVE.md`.
- O usuário também tem um backup manual (`backup.ps1`, por SSH) na máquina dele, fora do repositório.

## Documentação
- `README.md` (visão geral, prints em `docs/screenshots/`), `docs/BACKUP-DRIVE.md`, `docs/pec/` (exportação do e-SUS PEC).

## Convenções e cuidados
- Interface e documentação em **português do Brasil**. Mensagens de commit também.
- **O repositório é público.** `src/server/seeds/planilhas/lote1_jul2025_nov2026.json` traz nomes reais de profissionais: não ampliar esse tipo de dado, e usar nomes fictícios em prints e exemplos.
- Dados sensíveis de saúde pública: nunca colocar senhas, tokens ou dados reais de profissionais em commits ou no chat.
- Metas que deixam de valer são **arquivadas, nunca apagadas**; produção lançada nunca é copiada entre competências.
- Mudanças de esquema entram como nova migração numerada, nunca editando migrações já aplicadas.
- Não faça push na `main` sem o usuário pedir: desenvolva na branch indicada pela sessão.
- Não crie pull request sem pedido explícito.
