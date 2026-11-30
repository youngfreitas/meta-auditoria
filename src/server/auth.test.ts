import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'os';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

// O db.ts abre data/ relativo ao cwd: isola num diretório temporário antes de importar.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ma-auth-'));
process.chdir(tmp);
const { db, initDatabase } = await import('./db');
const auth = await import('./auth');
initDatabase();

const mkUser = (id: string, perfil: 'operador' | 'auditor' | 'acompanhamento' = 'acompanhamento', senha = 'senha-forte-1') =>
  db.prepare(`INSERT INTO users (id, nome, email, cargo, perfil, senha_hash) VALUES (?, ?, ?, 'Teste', ?, ?)`)
    .run(id, id, id, perfil, auth.hashSenha(senha, 4));

function resMock() {
  const r: any = { code: 200, body: undefined, status(c: number) { r.code = c; return r; }, json(b: any) { r.body = b; return r; }, clearCookie() { return r; } };
  return r;
}

test('hash e verificação de senha', () => {
  const h = auth.hashSenha('abc12345', 4);
  assert.notEqual(h, 'abc12345');
  assert.ok(auth.verificarSenha('abc12345', h));
  assert.ok(!auth.verificarSenha('errada', h));
  assert.ok(!auth.verificarSenha('x', ''));
});

test('banco não guarda senha em texto puro nem demos', () => {
  const cols = (db.prepare('PRAGMA table_info(users)').all() as any[]).map((c) => c.name);
  assert.ok(cols.includes('senha_hash'));
  assert.ok(!cols.includes('senha'));
  assert.equal((db.prepare("SELECT COUNT(*) c FROM users WHERE id LIKE 'usr-med-%' OR id = 'usr-admin'").get() as any).c, 0);
});

test('sessão guarda só o hash do token, expira e é revogável', () => {
  mkUser('u1');
  const { token } = auth.criarSessao('u1', '1.1.1.1', 'jest');
  assert.equal((db.prepare('SELECT COUNT(*) c FROM sessoes WHERE id = ?').get(token) as any).c, 0);
  assert.equal((db.prepare('SELECT COUNT(*) c FROM sessoes WHERE id = ?').get(crypto.createHash('sha256').update(token).digest('hex')) as any).c, 1);
  assert.equal(auth.lerSessao(token)?.id, 'u1');
  assert.equal(auth.lerSessao('token-invalido'), null);

  db.prepare('UPDATE sessoes SET expira_em = ?').run(new Date(Date.now() - 1000).toISOString());
  assert.equal(auth.lerSessao(token), null);

  const b = auth.criarSessao('u1');
  const sid = auth.lerSessao(b.token)!.sessaoId;
  assert.ok(auth.revogarSessao(sid));
  assert.equal(auth.lerSessao(b.token), null);
});

test('usuário inativo perde a sessão', () => {
  mkUser('u2');
  const { token } = auth.criarSessao('u2');
  assert.ok(auth.lerSessao(token));
  db.prepare('UPDATE users SET ativo = 0 WHERE id = ?').run('u2');
  assert.equal(auth.lerSessao(token), null);
});

test('bloqueio após 5 falhas', () => {
  mkUser('u3');
  for (let i = 0; i < 4; i++) assert.equal(auth.registrarFalha('u3'), false);
  assert.equal(auth.registrarFalha('u3'), true);
  const u = db.prepare('SELECT bloqueado_ate FROM users WHERE id = ?').get('u3') as any;
  assert.ok(auth.estaBloqueado(u.bloqueado_ate));
  auth.registrarSucesso('u3');
  assert.ok(!auth.estaBloqueado((db.prepare('SELECT bloqueado_ate FROM users WHERE id = ?').get('u3') as any).bloqueado_ate));
});

test('requireAuth / requirePerm', () => {
  mkUser('padrao1'); mkUser('dev1', 'operador');
  const semCookie: any = { cookies: {} };
  const r1 = resMock(); let n = false;
  auth.requireAuth(semCookie, r1, () => { n = true; });
  assert.equal(r1.code, 401); assert.ok(!n);

  const t = auth.criarSessao('padrao1').token;
  const reqP: any = { cookies: { [auth.COOKIE_NAME]: t } };
  auth.requireAuth(reqP, resMock(), () => { n = true; });
  assert.ok(n); assert.equal(reqP.user.perfil, 'acompanhamento');
  const r2 = resMock(); n = false;
  auth.requirePerm('admin.usuarios')(reqP, r2, () => { n = true; });
  assert.equal(r2.code, 403); assert.ok(!n);

  const reqD: any = { cookies: { [auth.COOKIE_NAME]: auth.criarSessao('dev1').token } };
  auth.requireAuth(reqD, resMock(), () => {});
  auth.requirePerm('admin.usuarios')(reqD, resMock(), () => { n = true; });
  assert.ok(n);
});

test('mutações exigem application/json', () => {
  const r = resMock(); let n = false;
  auth.requireJsonMutation({ method: 'POST', headers: { 'content-type': 'text/plain' } } as any, r, () => { n = true; });
  assert.equal(r.code, 415); assert.ok(!n);
  auth.requireJsonMutation({ method: 'POST', headers: { 'content-type': 'application/json' } } as any, resMock(), () => { n = true; });
  assert.ok(n);
});

test('bootstrap cria dev uma vez, com hash e troca obrigatória se senha gerada', () => {
  db.prepare("DELETE FROM users WHERE perfil = 'operador'").run();
  delete process.env.OPERADOR_PASSWORD;
  const log = console.log; console.log = () => {};
  auth.bootstrapOperador(); auth.bootstrapOperador();
  console.log = log;
  const devs = db.prepare("SELECT * FROM users WHERE perfil = 'operador'").all() as any[];
  assert.equal(devs.length, 1);
  assert.equal(devs[0].trocar_senha, 1);
  assert.match(devs[0].senha_hash, /^\$2[aby]\$/);
});

test.after(() => { process.chdir(os.tmpdir()); fs.rmSync(tmp, { recursive: true, force: true }); });
