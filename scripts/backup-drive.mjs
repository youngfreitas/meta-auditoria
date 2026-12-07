#!/usr/bin/env node
// Backup do banco SQLite de produção para uma pasta do Google Drive.
//
// Uso (dentro do container):  node scripts/backup-drive.mjs
//
// Variáveis de ambiente:
//   GDRIVE_FOLDER_ID       (obrigatória) ID da pasta de destino no Drive
//   GDRIVE_CLIENT_ID       (obrigatória) OAuth client id
//   GDRIVE_CLIENT_SECRET   (obrigatória) OAuth client secret
//   GDRIVE_REFRESH_TOKEN   (obrigatória) refresh token da conta dona da pasta
//   BACKUP_RETENTION_DAYS  (opcional, padrão 30) apaga backups mais antigos que isso
//   DB_PATH                (opcional) padrão: ./data/producao_saude.db
//   BACKUP_DRY_RUN=1       (opcional) gera e valida o backup, mas não envia ao Drive
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';

const PREFIX = 'meta-auditoria-';
const SUFFIX = '.db.gz';
const dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'producao_saude.db');
const dryRun = process.env.BACKUP_DRY_RUN === '1';
const retentionDays = Number(process.env.BACKUP_RETENTION_DAYS || 30);

const log = (m) => console.log(`[backup ${new Date().toISOString()}] ${m}`);

function carimbo() {
  // Horário de Brasília, independente do TZ do container.
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date()).map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}_${p.hour}${p.minute}`;
}

async function gerarBackupLocal() {
  if (!fs.existsSync(dbPath)) throw new Error(`Banco não encontrado em ${dbPath}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-'));
  const copia = path.join(dir, 'copia.db');
  const src = new Database(dbPath, { readonly: true, fileMustExist: true });
  try {
    // API de backup do SQLite: cópia consistente mesmo com o app escrevendo (WAL).
    await src.backup(copia);
  } finally {
    src.close();
  }
  const chk = new Database(copia, { readonly: true });
  try {
    const r = chk.pragma('integrity_check', { simple: true });
    if (r !== 'ok') throw new Error(`integrity_check falhou: ${r}`);
    const tabelas = chk.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table'").get().n;
    log(`Cópia consistente gerada (${tabelas} tabelas, integrity_check ok).`);
  } finally {
    chk.close();
  }
  const nome = `${PREFIX}${carimbo()}${SUFFIX}`;
  const gz = path.join(dir, nome);
  await pipeline(fs.createReadStream(copia), zlib.createGzip({ level: 9 }), fs.createWriteStream(gz));
  fs.rmSync(copia);
  return { dir, gz, nome };
}

async function tokenDeAcesso() {
  const body = new URLSearchParams({
    client_id: process.env.GDRIVE_CLIENT_ID,
    client_secret: process.env.GDRIVE_CLIENT_SECRET,
    refresh_token: process.env.GDRIVE_REFRESH_TOKEN,
    grant_type: 'refresh_token',
  });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body });
  const j = await r.json();
  if (!r.ok) throw new Error(`Falha ao obter token do Google: ${JSON.stringify(j)}`);
  return j.access_token;
}

async function enviar(token, folderId, gz, nome) {
  const tamanho = fs.statSync(gz).size;
  const ini = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': 'application/gzip',
      'X-Upload-Content-Length': String(tamanho),
    },
    body: JSON.stringify({ name: nome, parents: [folderId] }),
  });
  if (!ini.ok) throw new Error(`Falha ao iniciar upload (${ini.status}): ${await ini.text()}`);
  const url = ini.headers.get('location');
  const up = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/gzip', 'Content-Length': String(tamanho) },
    body: fs.readFileSync(gz),
  });
  const j = await up.json();
  if (!up.ok) throw new Error(`Falha no upload (${up.status}): ${JSON.stringify(j)}`);
  log(`Enviado ao Drive: ${j.name} (id ${j.id}, ${(tamanho / 1024).toFixed(0)} KB).`);
  return j.id;
}

async function aplicarRetencao(token, folderId) {
  const limite = Date.now() - retentionDays * 86400_000;
  const q = encodeURIComponent(`'${folderId}' in parents and name contains '${PREFIX}' and trashed = false`);
  let pageToken = '';
  let apagados = 0;
  do {
    const r = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,createdTime)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? `&pageToken=${pageToken}` : ''}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    const j = await r.json();
    if (!r.ok) throw new Error(`Falha ao listar backups: ${JSON.stringify(j)}`);
    for (const f of j.files) {
      if (!f.name.startsWith(PREFIX) || !f.name.endsWith(SUFFIX)) continue;
      if (new Date(f.createdTime).getTime() < limite) {
        const d = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?supportsAllDrives=true`, {
          method: 'DELETE', headers: { Authorization: `Bearer ${token}` },
        });
        if (d.ok) { apagados++; log(`Retenção: removido ${f.name}`); }
        else log(`Aviso: não foi possível remover ${f.name} (${d.status})`);
      }
    }
    pageToken = j.nextPageToken || '';
  } while (pageToken);
  log(`Retenção de ${retentionDays} dias aplicada (${apagados} removido(s)).`);
}

async function main() {
  const { dir, gz, nome } = await gerarBackupLocal();
  try {
    if (dryRun) {
      log(`DRY RUN: backup válido em ${gz} (${fs.statSync(gz).size} bytes). Nada foi enviado.`);
      return;
    }
    for (const v of ['GDRIVE_FOLDER_ID', 'GDRIVE_CLIENT_ID', 'GDRIVE_CLIENT_SECRET', 'GDRIVE_REFRESH_TOKEN']) {
      if (!process.env[v]) throw new Error(`Variável de ambiente ausente: ${v}`);
    }
    const token = await tokenDeAcesso();
    await enviar(token, process.env.GDRIVE_FOLDER_ID, gz, nome);
    await aplicarRetencao(token, process.env.GDRIVE_FOLDER_ID);
    log('Backup concluído com sucesso.');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error(`[backup] ERRO: ${e.message}`); process.exit(1); });
