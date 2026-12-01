import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { guardaPermissoes, permissaoExigida } from './permissoesRotas';
import { executarMigracoes, MIGRACOES, USERS_DDL } from './migracoes';

function chamar(perfil: string, method: string, url: string) {
  let code = 200; let passou = false;
  const res: any = { status(c: number) { code = c; return this; }, json() { return this; } };
  guardaPermissoes({ method, originalUrl: url, user: { perfil } } as any, res, () => { passou = true; });
  return passou ? 200 : code;
}

const casos: [string, string, Record<string, number>][] = [
  ['POST', '/api/unidades', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['POST', '/api/vinculos', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['PUT', '/api/vinculos/abc', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['DELETE', '/api/cadastros/unidades/1', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['POST', '/api/competencias', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['POST', '/api/competencias/2026-01/copiar', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['PUT', '/api/competencias/2026-01/status', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['PUT', '/api/vinculos/meta', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['POST', '/api/contratos', { operador: 200, auditor: 403, acompanhamento: 403 }],
  ['POST', '/api/contratos/c1/aditivos', { operador: 200, auditor: 403, acompanhamento: 403 }],
  ['GET', '/api/admin/usuarios', { operador: 200, auditor: 403, acompanhamento: 403 }],
  ['PUT', '/api/admin/usuarios/u1/perfil', { operador: 200, auditor: 403, acompanhamento: 403 }],
  ['POST', '/api/producao/batch', { operador: 200, auditor: 200, acompanhamento: 200 }],
  ['POST', '/api/acs/populacao', { operador: 200, auditor: 200, acompanhamento: 200 }],
  ['GET', '/api/importacoes?competencia_id=1', { operador: 200, auditor: 200, acompanhamento: 403 }],
  ['GET', '/api/contratos', { operador: 200, auditor: 200, acompanhamento: 200 }],
  ['GET', '/api/export/csv?competencia=1', { operador: 200, auditor: 200, acompanhamento: 200 }],
  ['POST', '/api/rota-desconhecida', { operador: 403, auditor: 403, acompanhamento: 403 }],
];

for (const [m, url, esperado] of casos) {
  test(`${m} ${url}`, () => {
    for (const [perfil, code] of Object.entries(esperado)) assert.equal(chamar(perfil, m, url), code, perfil);
  });
}

test('regra de contratos não captura /api/cargos', () => {
  assert.equal(permissaoExigida('POST', '/api/cargos'), 'cadastro.rede');
});

test('migração 004 converte perfis, preserva dados e revoga sessões dos rebaixados', () => {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`CREATE TABLE schema_migrations (id TEXT PRIMARY KEY, aplicada_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE sessoes (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, revogada_em TEXT);
    CREATE TABLE audit_logs (id TEXT PRIMARY KEY, user_id TEXT, user_nome TEXT, user_perfil TEXT, ip TEXT, acao TEXT, entidade TEXT, entidade_id TEXT, valor_anterior TEXT, valor_novo TEXT, justificativa TEXT);
    CREATE TABLE users (id TEXT PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL UNIQUE, cargo TEXT NOT NULL DEFAULT 'x',
      perfil TEXT NOT NULL DEFAULT 'padrao' CHECK (perfil IN ('dev','padrao')), senha_hash TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1,
      trocar_senha INTEGER NOT NULL DEFAULT 0, tentativas_falhas INTEGER NOT NULL DEFAULT 0, bloqueado_ate TEXT, ultimo_login TEXT,
      criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, unidades_autorizadas TEXT);
    INSERT INTO users (id,nome,email,perfil,senha_hash) VALUES ('a','A','a','dev','h'),('b','B','b','padrao','h');
    INSERT INTO sessoes (id,user_id) VALUES ('s1','a'),('s2','b');`);
  executarMigracoes(db, MIGRACOES.filter((m) => m.id === '004_perfis'));
  const u = db.prepare('SELECT id, perfil, senha_hash FROM users ORDER BY id').all();
  assert.deepEqual(u, [{ id: 'a', perfil: 'operador', senha_hash: 'h' }, { id: 'b', perfil: 'acompanhamento', senha_hash: 'h' }]);
  assert.equal((db.prepare("SELECT revogada_em FROM sessoes WHERE id='s1'").get() as any).revogada_em, null);
  assert.ok((db.prepare("SELECT revogada_em FROM sessoes WHERE id='s2'").get() as any).revogada_em);
  assert.equal((db.prepare("SELECT COUNT(*) c FROM audit_logs WHERE acao='MIGRACAO_PERFIS'").get() as any).c, 1);
  assert.throws(() => db.prepare("INSERT INTO users (id,nome,email,perfil,senha_hash) VALUES ('c','C','c','dev','h')").run());
  void USERS_DDL;
});
