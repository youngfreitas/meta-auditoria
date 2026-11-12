import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db';

export const COOKIE_NAME = 'ma_sessao';
export const SESSAO_HORAS = 12;
export const MAX_FALHAS = 5;
export const BLOQUEIO_MINUTOS = 15;
export const SENHA_MIN = 8;
const BCRYPT_COST = 12;

export type Perfil = 'dev' | 'padrao';

export interface AuthUser {
  id: string;
  nome: string;
  email: string;
  cargo: string;
  perfil: Perfil;
  trocar_senha: number;
  unidades_autorizadas: string | null;
  sessaoId: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

// ---------- Senhas ----------

export function hashSenha(senha: string, cost = BCRYPT_COST): string {
  return bcrypt.hashSync(senha, cost);
}

export function verificarSenha(senha: string, hash: string): boolean {
  try {
    return bcrypt.compareSync(senha, hash);
  } catch {
    return false;
  }
}

export function gerarSenhaTemporaria(): string {
  // 12 caracteres sem símbolos ambíguos
  const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 12; i++) out += alfabeto[crypto.randomInt(alfabeto.length)];
  return out;
}

export function validarNovaSenha(senha: unknown): string | null {
  if (typeof senha !== 'string' || senha.length < SENHA_MIN) {
    return `A nova senha deve ter pelo menos ${SENHA_MIN} caracteres.`;
  }
  return null;
}

// ---------- Sessões ----------

const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');
const iso = (d: Date) => d.toISOString();

export function criarSessao(userId: string, ip?: string, userAgent?: string): { token: string; expiraEm: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const expiraEm = iso(new Date(Date.now() + SESSAO_HORAS * 3600_000));
  db.prepare(
    `INSERT INTO sessoes (id, user_id, criada_em, expira_em, ultimo_acesso, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(sha256(token), userId, iso(new Date()), expiraEm, iso(new Date()), ip || null, (userAgent || '').slice(0, 300) || null);
  return { token, expiraEm };
}

/** Valida o token, renova a expiração (deslizante) e devolve o usuário; null se inválida. */
export function lerSessao(token: string | undefined): AuthUser | null {
  if (!token) return null;
  const id = sha256(token);
  const agora = new Date();
  const row = db.prepare(
    `SELECT s.id AS sessaoId, s.expira_em, s.revogada_em,
            u.id, u.nome, u.email, u.cargo, u.perfil, u.trocar_senha, u.unidades_autorizadas, u.ativo
     FROM sessoes s JOIN users u ON u.id = s.user_id WHERE s.id = ?`
  ).get(id) as any;
  if (!row || row.revogada_em || !row.ativo) return null;
  if (new Date(row.expira_em) <= agora) return null;
  db.prepare('UPDATE sessoes SET ultimo_acesso = ?, expira_em = ? WHERE id = ?').run(
    iso(agora),
    iso(new Date(agora.getTime() + SESSAO_HORAS * 3600_000)),
    id
  );
  const { expira_em, revogada_em, ativo, ...user } = row;
  return user as AuthUser;
}

export function revogarSessao(sessaoId: string): boolean {
  return db.prepare('UPDATE sessoes SET revogada_em = ? WHERE id = ? AND revogada_em IS NULL').run(iso(new Date()), sessaoId).changes > 0;
}

export function revogarSessoesDoUsuario(userId: string, exceto?: string): number {
  return db
    .prepare('UPDATE sessoes SET revogada_em = ? WHERE user_id = ? AND revogada_em IS NULL AND id != ?')
    .run(iso(new Date()), userId, exceto || '').changes;
}

export function tokenDoRequest(req: Request): string | undefined {
  return req.cookies?.[COOKIE_NAME];
}

export function opcoesCookie() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSAO_HORAS * 3600_000,
  };
}

// ---------- Bloqueio por força bruta ----------

export function estaBloqueado(bloqueadoAte: string | null | undefined): boolean {
  return !!bloqueadoAte && new Date(bloqueadoAte) > new Date();
}

/** Registra falha; devolve true se esta falha bloqueou a conta. */
export function registrarFalha(userId: string): boolean {
  const u = db.prepare('SELECT tentativas_falhas FROM users WHERE id = ?').get(userId) as any;
  const tentativas = (u?.tentativas_falhas || 0) + 1;
  if (tentativas >= MAX_FALHAS) {
    db.prepare('UPDATE users SET tentativas_falhas = 0, bloqueado_ate = ? WHERE id = ?').run(
      iso(new Date(Date.now() + BLOQUEIO_MINUTOS * 60_000)),
      userId
    );
    return true;
  }
  db.prepare('UPDATE users SET tentativas_falhas = ? WHERE id = ?').run(tentativas, userId);
  return false;
}

export function registrarSucesso(userId: string) {
  db.prepare('UPDATE users SET tentativas_falhas = 0, bloqueado_ate = NULL, ultimo_login = ? WHERE id = ?').run(iso(new Date()), userId);
}

// ---------- Middlewares ----------

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = lerSessao(tokenDoRequest(req));
  if (!user) {
    res.clearCookie(COOKIE_NAME, { path: '/' });
    return res.status(401).json({ error: 'Sessão expirada ou inexistente. Faça login novamente.' });
  }
  req.user = user;
  next();
}

export function requireDev(req: Request, res: Response, next: NextFunction) {
  if (req.user?.perfil !== 'dev') {
    return res.status(403).json({ error: 'Acesso restrito ao perfil dev.' });
  }
  next();
}

/** Barreira simples contra CSRF (junto com SameSite): mutações precisam ser JSON. */
export function requireJsonMutation(req: Request, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const tipo = String(req.headers['content-type'] || '').toLowerCase();
  if (!tipo.startsWith('application/json')) {
    return res.status(415).json({ error: 'Content-Type deve ser application/json.' });
  }
  next();
}

export function ipDoRequest(req: Request): string {
  return req.ip || req.socket.remoteAddress || '';
}

// ---------- Bootstrap do dev ----------

export function bootstrapDev() {
  const existe = db.prepare("SELECT 1 FROM users WHERE perfil = 'dev' LIMIT 1").get();
  if (existe) return;
  const login = (process.env.DEV_LOGIN || 'dev').trim().toLowerCase();
  const nome = (process.env.DEV_NOME || 'Desenvolvedor').trim();
  let senha = process.env.DEV_PASSWORD;
  let gerada = false;
  if (!senha) {
    senha = gerarSenhaTemporaria();
    gerada = true;
  }
  // Se o login já existe como padrão, promove em vez de duplicar.
  const dup = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(login) as any;
  if (dup) db.prepare('DELETE FROM users WHERE id = ?').run(dup.id);
  db.prepare(
    `INSERT INTO users (id, nome, email, cargo, perfil, senha_hash, trocar_senha, unidades_autorizadas)
     VALUES (?, ?, ?, 'Desenvolvedor', 'dev', ?, ?, '[]')`
  ).run(`usr-${crypto.randomUUID()}`, nome, login, hashSenha(senha), gerada ? 1 : 0);
  if (gerada) {
    console.log('==============================================================');
    console.log(' Usuário dev criado (senha exibida apenas desta vez):');
    console.log(`   login: ${login}`);
    console.log(`   senha: ${senha}`);
    console.log(' Será exigida a troca de senha no primeiro acesso.');
    console.log('==============================================================');
  } else {
    console.log(`Usuário dev "${login}" criado a partir de DEV_LOGIN/DEV_PASSWORD.`);
  }
}
