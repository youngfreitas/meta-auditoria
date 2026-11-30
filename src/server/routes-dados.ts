import type { Express } from 'express';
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

export function registerDadosRoutes(app: Express) {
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
    const cols = colunasDe(tabela);
    const linhas = db.prepare(`SELECT ${cols.map(ident).join(', ')} FROM ${ident(tabela)}`).all() as Record<string, unknown>[];
    const csv = '﻿' + [cols.map(celula).join(';'), ...linhas.map((l) => cols.map((c) => celula(l[c])).join(';'))].join('\r\n') + '\r\n';
    recordAudit(req, 'EXPORTACAO_BANCO', 'SISTEMA', tabela, null, { tabela, linhas: linhas.length });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="banco_${tabela}.csv"`);
    res.send(csv);
  });
}
