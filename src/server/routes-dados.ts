import fs from 'fs';
import path from 'path';
import type { Express } from 'express';
import XLSX from 'xlsx';
import { db } from './db';
import { recordAudit } from './routes-auth';

/** Tabelas que nunca saem: guardam credenciais de acesso. */
const TABELAS_BLOQUEADAS = new Set(['sessoes']);
/** Colunas sensíveis omitidas na exportação. */
const COLUNAS_BLOQUEADAS: Record<string, Set<string>> = {
  users: new Set(['senha_hash', 'tentativas_falhas', 'bloqueado_ate']),
};

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;

function tabelasExportaveis(): string[] {
  return (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).all() as { name: string }[])
    .map((t) => t.name).filter((n) => !TABELAS_BLOQUEADAS.has(n));
}

function colunasDe(tabela: string): string[] {
  const bloq = COLUNAS_BLOQUEADAS[tabela];
  return (db.prepare(`PRAGMA table_info(${ident(tabela)})`).all() as { name: string }[]).map((c) => c.name).filter((c) => !bloq?.has(c));
}

/** Valor de célula: aspas escapadas e proteção contra fórmulas do Excel (= + - @) em textos. */
function celula(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'number' || typeof v === 'bigint' ? String(v) : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function gerarCsv(tabela: string): { csv: string; linhas: number } {
  const cols = colunasDe(tabela);
  const linhas = db.prepare(`SELECT ${cols.map(ident).join(', ')} FROM ${ident(tabela)}`).all() as Record<string, unknown>[];
  const csv = '\uFEFF' + [cols.map(celula).join(';'), ...linhas.map((l) => cols.map((c) => celula(l[c])).join(';'))].join('\r\n') + '\r\n';
  return { csv, linhas: linhas.length };
}

const contar = (sql: string, ...p: unknown[]) => (db.prepare(sql).get(...p) as { n: number }).n;

/** Cópias de segurança guardadas ao lado do banco. */
function listarCopias() {
  const pasta = path.dirname(db.name);
  const prefixo = `${path.basename(db.name)}.bak`;
  return fs.readdirSync(pasta).filter((n) => n.startsWith(prefixo)).map((nome) => {
    const s = fs.statSync(path.join(pasta, nome));
    return { nome, bytes: s.size, criada_em: s.mtime.toISOString() };
  }).sort((a, b) => b.criada_em.localeCompare(a.criada_em));
}

const carimbo = () => new Date().toLocaleString('sv-SE').replace(/[ :]/g, '-');

export function registerDadosRoutes(app: Express) {
  app.get('/api/admin/resumo', (req, res) => {
    const agora = new Date().toISOString();
    const semana = "datetime('now', '-7 days')";
    res.json({
      usuarios: {
        total: contar('SELECT COUNT(*) AS n FROM users'),
        ativos: contar('SELECT COUNT(*) AS n FROM users WHERE ativo = 1'),
        bloqueados: contar('SELECT COUNT(*) AS n FROM users WHERE ativo = 0 OR bloqueado_ate > ?', agora),
        troca_pendente: contar('SELECT COUNT(*) AS n FROM users WHERE ativo = 1 AND trocar_senha = 1'),
        sem_acesso: contar("SELECT COUNT(*) AS n FROM users WHERE ativo = 1 AND (ultimo_login IS NULL OR datetime(ultimo_login) < datetime('now', '-30 days'))"),
      },
      sessoes_ativas: contar('SELECT COUNT(*) AS n FROM sessoes WHERE revogada_em IS NULL AND expira_em > ?', agora),
      falhas_login_7d: contar(`SELECT COUNT(*) AS n FROM audit_logs WHERE acao = 'LOGIN_FALHA' AND created_at >= ${semana}`),
      alteracoes_7d: contar(`SELECT COUNT(*) AS n FROM audit_logs WHERE acao NOT IN ('LOGIN', 'LOGOUT', 'LOGIN_FALHA') AND created_at >= ${semana}`),
      banco: { bytes: fs.statSync(db.name).size, tabelas: tabelasExportaveis().length, copias: listarCopias() },
      por_usuario: db.prepare(`SELECT user_nome AS nome, COUNT(*) AS acoes FROM audit_logs
        WHERE acao NOT IN ('LOGIN', 'LOGOUT', 'LOGIN_FALHA') AND created_at >= datetime('now', '-30 days')
        GROUP BY user_nome ORDER BY acoes DESC LIMIT 5`).all(),
      recentes: db.prepare("SELECT id, created_at, user_nome, acao, entidade FROM audit_logs WHERE acao NOT IN ('LOGIN', 'LOGOUT') ORDER BY created_at DESC, rowid DESC LIMIT 8").all(),
      seguranca: db.prepare(`SELECT id, created_at, user_nome, acao, ip FROM audit_logs
        WHERE acao IN ('LOGIN_FALHA', 'BLOQUEIO_USUARIO', 'REDEFINICAO_SENHA', 'ALTERACAO_PERFIL_USUARIO', 'REVOGACAO_SESSAO', 'EXPORTACAO_BANCO')
        ORDER BY created_at DESC, rowid DESC LIMIT 8`).all(),
    });
  });

  app.post('/api/admin/dados/copia', (req, res) => {
    const destino = `${db.name}.bak-manual-${carimbo()}`;
    if (fs.existsSync(destino)) return res.status(409).json({ error: 'Já existe uma cópia deste instante. Tente novamente.' });
    db.exec(`VACUUM INTO '${destino.replace(/'/g, "''")}'`);
    recordAudit(req, 'BACKUP_BANCO', 'SISTEMA', path.basename(destino), null, null);
    res.status(201).json({ nome: path.basename(destino) });
  });

  app.get('/api/admin/dados/integridade', (_req, res) => {
    const problemas = (db.pragma('integrity_check') as { integrity_check: string }[]).map((r) => r.integrity_check).filter((t) => t !== 'ok');
    const orfaos = (db.pragma('foreign_key_check') as unknown[]).length;
    res.json({ problemas, orfaos });
  });

  /** Uma tabela vira um .csv; várias (ou o banco todo) viram um .zip com um .csv por tabela. */
  app.get('/api/admin/dados/exportar', (req, res) => {
    const disponiveis = tabelasExportaveis();
    const pedidas = req.query.tabelas ? [...new Set(String(req.query.tabelas).split(','))] : disponiveis;
    if (pedidas.some((t) => !disponiveis.includes(t))) return res.status(404).json({ error: 'Tabela não encontrada ou não disponível para exportação.' });
    const arquivos = pedidas.map((t) => ({ t, ...gerarCsv(t) }));
    const completo = pedidas.length === disponiveis.length;
    recordAudit(req, 'EXPORTACAO_BANCO', 'SISTEMA', completo ? 'banco completo' : pedidas.join(', ').slice(0, 200), null,
      { tabelas: pedidas.length, linhas: arquivos.reduce((s, a) => s + a.linhas, 0) });
    if (arquivos.length === 1) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="banco_${arquivos[0].t}.csv"`);
      return res.send(arquivos[0].csv);
    }
    const zip = XLSX.CFB.utils.cfb_new();
    for (const a of arquivos) XLSX.CFB.utils.cfb_add(zip, `${a.t}.csv`, Buffer.from(a.csv, 'utf8'));
    XLSX.CFB.utils.cfb_del(zip, '\u0001Sh33tJ5');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="banco_${completo ? 'completo' : 'selecao'}_${carimbo()}.zip"`);
    res.send(XLSX.CFB.write(zip, { fileType: 'zip', type: 'buffer', compression: true }));
  });

  // Já protegido por requirePerm('admin.usuarios') (app.use('/api/admin', ...) em registerAdminRoutes).
  app.get('/api/admin/dados/tabelas', (_req, res) => {
    res.json(tabelasExportaveis().map((nome) => ({
      nome,
      linhas: (db.prepare(`SELECT COUNT(*) AS n FROM ${ident(nome)}`).get() as { n: number }).n,
      colunas: colunasDe(nome).length,
    })));
  });

  app.get('/api/admin/dados/:tabela/csv', (req, res) => {
    const tabela = req.params.tabela;
    if (!tabelasExportaveis().includes(tabela)) return res.status(404).json({ error: 'Tabela não encontrada ou não disponível para exportação.' });
    const { csv, linhas } = gerarCsv(tabela);
    recordAudit(req, 'EXPORTACAO_BANCO', 'SISTEMA', tabela, null, { tabela, linhas });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="banco_${tabela}.csv"`);
    res.send(csv);
  });
}
