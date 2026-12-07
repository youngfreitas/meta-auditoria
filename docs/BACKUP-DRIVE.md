# Backup automático do banco para o Google Drive

O banco de produção é o SQLite `data/producao_saude.db` (volume `/app/data` no Coolify).
O script `scripts/backup-drive.mjs`:

1. gera uma cópia **consistente** com a API de backup do SQLite (seguro mesmo com o sistema em uso);
2. valida (`integrity_check`) e comprime (`meta-auditoria-AAAA-MM-DD_HHMM.db.gz`, horário de Brasília);
3. envia para uma pasta do Google Drive;
4. apaga da pasta os backups com mais de 30 dias (`BACKUP_RETENTION_DAYS`).

## Configuração (uma vez)

### 1. Pasta no Drive
Crie a pasta (ex.: "Backups Meta Auditoria"). O ID é o trecho final da URL:
`https://drive.google.com/drive/folders/<ID_DA_PASTA>`

### 2. Credenciais OAuth do Google
1. Google Cloud Console → crie um projeto → **APIs e serviços → Biblioteca → Google Drive API → Ativar**.
2. **Tela de consentimento OAuth**: tipo Externo, adicione seu e-mail como usuário de teste e **publique o app em "Produção"**
   (em "Teste" o refresh token expira em 7 dias).
3. **Credenciais → Criar → ID do cliente OAuth → Aplicativo da Web**, com o redirect
   `https://developers.google.com/oauthplayground`. Anote Client ID e Client Secret.
4. Abra https://developers.google.com/oauthplayground → engrenagem → marque **Use your own OAuth credentials** e cole os dados.
   Em "Step 1" informe o escopo `https://www.googleapis.com/auth/drive`, autorize com a conta dona da pasta,
   e em "Step 2" clique em **Exchange authorization code for tokens**. Copie o **Refresh token**.

### 3. Variáveis no Coolify (aplicação meta-auditoria → Environment Variables)
```
GDRIVE_FOLDER_ID=<ID_DA_PASTA>
GDRIVE_CLIENT_ID=...
GDRIVE_CLIENT_SECRET=...
GDRIVE_REFRESH_TOKEN=...
```
Faça o redeploy depois de mesclar o script na `main`.

### 4. Agendamento às 00:00 (Coolify → aplicação → Scheduled Tasks)
- Nome: `Backup do banco no Drive`
- Comando: `node scripts/backup-drive.mjs`
- Frequência: `0 0 * * *`
- Container: o da aplicação

O Coolify usa o fuso do servidor; confira em Servers → Configuration → Time Zone que está
`America/Sao_Paulo` (senão 00:00 será em UTC, ou seja, 21:00 de Brasília).

## Testar
Em **Execute Now** da tarefa agendada (ou `node scripts/backup-drive.mjs` no terminal do container).
`BACKUP_DRY_RUN=1` gera e valida o backup sem enviar. O histórico de execuções fica na própria tela de Scheduled Tasks.

## Restaurar
```bash
gunzip meta-auditoria-AAAA-MM-DD_HHMM.db.gz
# pare o app, substitua data/producao_saude.db pelo arquivo .db e remova data/producao_saude.db-wal e -shm
```
