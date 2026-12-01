import crypto from 'crypto';
import type { Express, Request } from 'express';
import * as XLSX from 'xlsx';
import { db } from './db';
import { ehPerfil, rotuloPerfil } from '../domain/permissoes';
import { nomeAcao, nomeEntidade, resumirValor } from '../lib/auditoria';
import { fmtDataHora } from '../lib/format';
import {
  COOKIE_NAME,
  criarSessao,
  estaBloqueado,
  gerarSenhaForte,
  gerarSenhaTemporaria,
  hashSenha,
  ipDoRequest,
  opcoesCookie,
  registrarFalha,
  registrarSucesso,
  requireAuth,
  requirePerm,
  revogarSessao,
  revogarSessoesDoUsuario,
  tokenDoRequest,
  validarNovaSenha,
  verificarSenha,
} from './auth';

// ---------- Auditoria ----------

export interface AutorAuditoria {
  userId: string;
  nome: string;
  perfil?: string | null;
  ip?: string | null;
}

export function gravarAuditoria(
  autor: AutorAuditoria,
  acao: string,
  entidade: string,
  entidadeId: string,
  anterior?: unknown,
  novo?: unknown,
  justificativa?: string | null
) {
  try {
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, user_nome, user_perfil, ip, acao, entidade, entidade_id, valor_anterior, valor_novo, justificativa)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `audit-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      autor.userId,
      autor.nome,
      autor.perfil ?? null,
      autor.ip ?? null,
      acao,
      entidade,
      entidadeId,
      anterior ? JSON.stringify(anterior) : null,
      novo ? JSON.stringify(novo) : null,
      justificativa || null
    );
  } catch (err) {
    console.error('Erro ao gravar log de auditoria:', err);
  }
}

/** Autor, perfil e IP vêm sempre da sessão; nunca do corpo da requisição. */
export function recordAudit(
  req: Request,
  acao: string,
  entidade: string,
  entidadeId: string,
  anterior?: unknown,
  novo?: unknown,
  justificativa?: string | null
) {
  const u = req.user;
  gravarAuditoria(
    { userId: u?.id ?? 'anonimo', nome: u?.nome ?? 'Anônimo', perfil: u?.perfil, ip: ipDoRequest(req) },
    acao, entidade, entidadeId, anterior, novo, justificativa
  );
}

const USER_PUBLICO = `id, nome, email, cargo, perfil, ativo, trocar_senha, ultimo_login, unidades_autorizadas, email_contato, telefone`;

function userDto(u: any) {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    cargo: u.cargo,
    perfil: u.perfil,
    ativo: u.ativo ?? 1,
    trocar_senha: u.trocar_senha ?? 0,
    ultimo_login: u.ultimo_login ?? null,
    unidades_autorizadas: u.unidades_autorizadas ?? '[]',
    email_contato: u.email_contato ?? '',
    telefone: u.telefone ?? '',
  };
}

// ---------- Rotas de autenticação ----------

export function registerAuthRoutes(app: Express) {
  app.post('/api/auth/login', (req, res) => {
    const login = String(req.body?.login ?? '').trim().toLowerCase();
    const senha = String(req.body?.senha ?? '');
    if (!login || !senha) {
      return res.status(400).json({ error: 'Informe o login e a senha para acessar.' });
    }
    const ip = ipDoRequest(req);
    const u = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(login) as any;
    const autor = (x: any): AutorAuditoria => ({ userId: x?.id ?? 'anonimo', nome: x?.nome ?? login, perfil: x?.perfil, ip });

    if (u && estaBloqueado(u.bloqueado_ate)) {
      gravarAuditoria(autor(u), 'LOGIN_FALHA', 'SISTEMA', u.id, null, { motivo: 'conta bloqueada' });
      return res.status(423).json({ error: 'Conta bloqueada temporariamente. Tente novamente mais tarde ou procure o administrador.' });
    }
    // Compara sempre (hash fictício quando o usuário não existe) para não vazar existência de login.
    const ok = verificarSenha(senha, u?.senha_hash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
    if (!u || !ok || !u.ativo) {
      let bloqueou = false;
      if (u && u.ativo) bloqueou = registrarFalha(u.id);
      gravarAuditoria(autor(u), 'LOGIN_FALHA', 'SISTEMA', u?.id ?? login, null, { login, bloqueou });
      return res.status(401).json({ error: 'Login ou senha incorretos.' });
    }

    registrarSucesso(u.id);
    const { token } = criarSessao(u.id, ip, req.headers['user-agent']);
    res.cookie(COOKIE_NAME, token, opcoesCookie());
    gravarAuditoria(autor(u), 'LOGIN', 'SISTEMA', u.id, null, { timestamp: new Date().toISOString() });
    res.json({ success: true, user: userDto(db.prepare(`SELECT ${USER_PUBLICO} FROM users WHERE id = ?`).get(u.id)) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = tokenDoRequest(req);
    if (token) {
      const row = db
        .prepare(
          `SELECT s.id, u.id AS uid, u.nome, u.perfil FROM sessoes s JOIN users u ON u.id = s.user_id
           WHERE s.id = ?`
        )
        .get(crypto.createHash('sha256').update(token).digest('hex')) as any;
      if (row && revogarSessao(row.id)) {
        gravarAuditoria({ userId: row.uid, nome: row.nome, perfil: row.perfil, ip: ipDoRequest(req) }, 'LOGOUT', 'SISTEMA', row.uid);
      }
    }
    res.clearCookie(COOKIE_NAME, { path: '/' });
    res.json({ success: true });
  });

  // A partir daqui exige sessão (também registrado globalmente em server.ts).
  app.get('/api/auth/me', requireAuth, (req, res) => {
    const u = db.prepare(`SELECT ${USER_PUBLICO} FROM users WHERE id = ?`).get(req.user!.id);
    res.json({ user: userDto(u) });
  });

  // Dados da própria conta: sempre o usuário da sessão.
  app.put('/api/auth/conta', requireAuth, (req, res) => {
    const nome = String(req.body?.nome ?? '').trim();
    const email = String(req.body?.email_contato ?? '').trim();
    const telefone = String(req.body?.telefone ?? '').trim();
    if (!nome || nome.length > 120) return res.status(400).json({ error: 'Informe o seu nome (até 120 caracteres).' });
    if (email && (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return res.status(400).json({ error: 'Informe um e-mail válido.' });
    if (telefone.length > 30) return res.status(400).json({ error: 'Telefone muito longo.' });
    const antes = db.prepare('SELECT nome, email_contato, telefone FROM users WHERE id = ?').get(req.user!.id);
    db.prepare('UPDATE users SET nome = ?, email_contato = ?, telefone = ? WHERE id = ?').run(nome, email || null, telefone || null, req.user!.id);
    recordAudit(req, 'ATUALIZACAO_CONTA', 'USER', req.user!.id, antes, { nome, email_contato: email, telefone });
    res.json({ user: userDto(db.prepare(`SELECT ${USER_PUBLICO} FROM users WHERE id = ?`).get(req.user!.id)) });
  });

  // Troca a própria senha por uma temporária; a nova é definida no próximo acesso.
  app.post('/api/auth/gerar-senha', requireAuth, (req, res) => {
    const senha = gerarSenhaForte();
    db.prepare('UPDATE users SET senha_hash = ?, trocar_senha = 1, tentativas_falhas = 0, bloqueado_ate = NULL WHERE id = ?').run(hashSenha(senha), req.user!.id);
    const n = revogarSessoesDoUsuario(req.user!.id, req.user!.sessaoId);
    recordAudit(req, 'REDEFINICAO_SENHA_PROPRIA', 'USER', req.user!.id, null, { sessoes_encerradas: n });
    res.json({ senha_temporaria: senha });
  });

  app.post('/api/auth/trocar-senha', requireAuth, (req, res) => {
    const { senha_atual, nova_senha } = req.body ?? {};
    const u = db.prepare('SELECT senha_hash FROM users WHERE id = ?').get(req.user!.id) as any;
    if (!verificarSenha(String(senha_atual ?? ''), u.senha_hash)) {
      return res.status(400).json({ error: 'A senha atual está incorreta.' });
    }
    const erro = validarNovaSenha(nova_senha);
    if (erro) return res.status(400).json({ error: erro });
    if (nova_senha === senha_atual) {
      return res.status(400).json({ error: 'A nova senha deve ser diferente da atual.' });
    }
    db.prepare('UPDATE users SET senha_hash = ?, trocar_senha = 0 WHERE id = ?').run(hashSenha(nova_senha), req.user!.id);
    const revogadas = revogarSessoesDoUsuario(req.user!.id, req.user!.sessaoId);
    recordAudit(req, 'TROCA_SENHA', 'USER', req.user!.id, null, { sessoes_encerradas: revogadas });
    res.json({ success: true });
  });
}

// ---------- Rotas administrativas (somente dev) ----------

export function registerAdminRoutes(app: Express) {
  app.use('/api/admin', requirePerm('admin.usuarios'));

  app.get('/api/admin/usuarios', (_req, res) => {
    const agora = new Date().toISOString();
    const rows = db
      .prepare(
        `SELECT ${USER_PUBLICO}, bloqueado_ate, criado_em,
          (SELECT COUNT(*) FROM sessoes s WHERE s.user_id = users.id AND s.revogada_em IS NULL AND s.expira_em > ?) AS sessoes_ativas
         FROM users ORDER BY nome`
      )
      .all(agora) as any[];
    res.json(
      rows.map((r) => ({
        ...userDto(r),
        bloqueado: estaBloqueado(r.bloqueado_ate),
        bloqueado_ate: r.bloqueado_ate,
        criado_em: r.criado_em,
        sessoes_ativas: r.sessoes_ativas,
      }))
    );
  });

  function validarCampos(body: any, parcial: boolean): string | null {
    if (!parcial || body.nome !== undefined) if (!String(body.nome ?? '').trim()) return 'Informe o nome completo.';
    if (!parcial || body.email !== undefined) if (!String(body.email ?? '').trim()) return 'Informe o login.';
    if (!parcial || body.cargo !== undefined) if (!String(body.cargo ?? '').trim()) return 'Informe o cargo.';
    return null;
  }

  app.post('/api/admin/usuarios', (req, res) => {
    const erro = validarCampos(req.body, false);
    if (erro) return res.status(400).json({ error: erro });
    const login = String(req.body.email).trim().toLowerCase();
    if (db.prepare('SELECT 1 FROM users WHERE LOWER(email) = ?').get(login)) {
      return res.status(400).json({ error: 'Este login já está em uso.' });
    }
    const perfil = req.body.perfil ?? 'acompanhamento';
    if (!ehPerfil(perfil)) return res.status(400).json({ error: 'Selecione um perfil de acesso válido.' });
    // Senha gerada pelo formulário (aleatória); sem ela, o servidor gera uma. A troca é sempre obrigatória no 1º acesso.
    let senhaTemp: string;
    if (req.body.senha !== undefined) {
      const erroSenha = validarNovaSenha(req.body.senha);
      if (erroSenha) return res.status(400).json({ error: erroSenha });
      senhaTemp = req.body.senha;
    } else {
      senhaTemp = gerarSenhaTemporaria();
    }
    const id = `usr-${crypto.randomUUID()}`;
    db.prepare(
      `INSERT INTO users (id, nome, email, cargo, perfil, senha_hash, trocar_senha, unidades_autorizadas)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(id, String(req.body.nome).trim(), login, String(req.body.cargo).trim(), perfil, hashSenha(senhaTemp), req.body.unidades_autorizadas || '[]');
    recordAudit(req, 'CADASTRO_USUARIO', 'USER', id, null, { nome: req.body.nome, cargo: req.body.cargo, perfil, login });
    res.status(201).json({ success: true, user: userDto(db.prepare(`SELECT ${USER_PUBLICO} FROM users WHERE id = ?`).get(id)), senha_temporaria: senhaTemp });
  });

  app.put('/api/admin/usuarios/:id', (req, res) => {
    const { id } = req.params;
    const atual = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!atual) return res.status(404).json({ error: 'Usuário não encontrado.' });
    const erro = validarCampos(req.body, true);
    if (erro) return res.status(400).json({ error: erro });
    if (req.body.perfil !== undefined && req.body.perfil !== atual.perfil) {
      return res.status(400).json({ error: 'Use a troca de perfil (PUT /api/admin/usuarios/:id/perfil).' });
    }
    const login = req.body.email !== undefined ? String(req.body.email).trim().toLowerCase() : atual.email;
    if (db.prepare('SELECT 1 FROM users WHERE LOWER(email) = ? AND id != ?').get(login, id)) {
      return res.status(400).json({ error: 'Este login já está em uso.' });
    }
    const novo = {
      nome: req.body.nome !== undefined ? String(req.body.nome).trim() : atual.nome,
      cargo: req.body.cargo !== undefined ? String(req.body.cargo).trim() : atual.cargo,
      unidades: req.body.unidades_autorizadas ?? atual.unidades_autorizadas,
    };
    db.prepare('UPDATE users SET nome = ?, email = ?, cargo = ?, unidades_autorizadas = ? WHERE id = ?').run(novo.nome, login, novo.cargo, novo.unidades, id);
    recordAudit(req, 'ATUALIZACAO_USUARIO', 'USER', id, { nome: atual.nome, cargo: atual.cargo, login: atual.email }, { nome: novo.nome, cargo: novo.cargo, login });
    res.json({ success: true, user: userDto(db.prepare(`SELECT ${USER_PUBLICO} FROM users WHERE id = ?`).get(id)) });
  });

  app.put('/api/admin/usuarios/:id/perfil', (req, res) => {
    const { id } = req.params;
    const perfil = req.body.perfil;
    if (!ehPerfil(perfil)) return res.status(400).json({ error: 'Selecione um perfil de acesso válido.' });
    const atual = db.prepare('SELECT id, perfil FROM users WHERE id = ?').get(id) as any;
    if (!atual) return res.status(404).json({ error: 'Usuário não encontrado.' });
    if (atual.perfil === perfil) return res.json({ success: true, user: userDto(db.prepare(`SELECT ${USER_PUBLICO} FROM users WHERE id = ?`).get(id)) });
    if (id === req.user!.id) return res.status(400).json({ error: 'Você não pode alterar o seu próprio perfil.' });
    if (atual.perfil === 'operador') {
      const n = (db.prepare("SELECT COUNT(*) AS n FROM users WHERE perfil = 'operador' AND ativo = 1").get() as any).n;
      if (n <= 1) return res.status(400).json({ error: 'Deve restar ao menos um Operador ativo.' });
    }
    db.transaction(() => {
      db.prepare('UPDATE users SET perfil = ? WHERE id = ?').run(perfil, id);
      // Sessões abertas carregam o perfil antigo na interface: força novo login.
      db.prepare('UPDATE sessoes SET revogada_em = CURRENT_TIMESTAMP WHERE user_id = ? AND revogada_em IS NULL').run(id);
    })();
    recordAudit(req, 'ALTERACAO_PERFIL_USUARIO', 'USER', id, { perfil: atual.perfil }, { perfil });
    res.json({ success: true, user: userDto(db.prepare(`SELECT ${USER_PUBLICO} FROM users WHERE id = ?`).get(id)) });
  });

  app.delete('/api/admin/usuarios/:id', (req, res) => {
    const { id } = req.params;
    if (id === req.user!.id) return res.status(400).json({ error: 'Você não pode excluir a si mesmo.' });
    const alvo = db.prepare('SELECT id, nome, email, cargo, perfil FROM users WHERE id = ?').get(id) as any;
    if (!alvo) return res.status(404).json({ error: 'Usuário não encontrado.' });
    if (alvo.perfil === 'operador') return res.status(400).json({ error: 'Usuários Operador não podem ser excluídos pela interface.' });
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    recordAudit(req, 'EXCLUSAO_USUARIO', 'USER', id, alvo, null);
    res.json({ success: true });
  });

  app.post('/api/admin/usuarios/:id/bloquear', (req, res) => {
    const { id } = req.params;
    if (id === req.user!.id) return res.status(400).json({ error: 'Você não pode bloquear a si mesmo.' });
    const alvo = db.prepare('SELECT id, nome FROM users WHERE id = ?').get(id) as any;
    if (!alvo) return res.status(404).json({ error: 'Usuário não encontrado.' });
    db.prepare('UPDATE users SET ativo = 0 WHERE id = ?').run(id);
    const n = revogarSessoesDoUsuario(id);
    recordAudit(req, 'BLOQUEIO_USUARIO', 'USER', id, { ativo: 1 }, { ativo: 0, sessoes_encerradas: n }, req.body?.justificativa);
    res.json({ success: true });
  });

  app.post('/api/admin/usuarios/:id/desbloquear', (req, res) => {
    const { id } = req.params;
    const alvo = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!alvo) return res.status(404).json({ error: 'Usuário não encontrado.' });
    db.prepare('UPDATE users SET ativo = 1, tentativas_falhas = 0, bloqueado_ate = NULL WHERE id = ?').run(id);
    recordAudit(req, 'DESBLOQUEIO_USUARIO', 'USER', id, { ativo: 0 }, { ativo: 1 });
    res.json({ success: true });
  });

  app.post('/api/admin/usuarios/:id/redefinir-senha', (req, res) => {
    const { id } = req.params;
    const alvo = db.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!alvo) return res.status(404).json({ error: 'Usuário não encontrado.' });
    const senhaTemp = gerarSenhaTemporaria();
    db.prepare('UPDATE users SET senha_hash = ?, trocar_senha = 1, tentativas_falhas = 0, bloqueado_ate = NULL WHERE id = ?').run(hashSenha(senhaTemp), id);
    // Se o dev redefiniu a própria senha, mantém a sessão corrente.
    const n = revogarSessoesDoUsuario(id, id === req.user!.id ? req.user!.sessaoId : undefined);
    recordAudit(req, 'REDEFINICAO_SENHA', 'USER', id, null, { sessoes_encerradas: n });
    res.json({ success: true, senha_temporaria: senhaTemp });
  });

  app.get('/api/admin/sessoes', (req, res) => {
    const rows = db
      .prepare(
        `SELECT s.id, s.user_id, u.nome AS user_nome, u.email AS login, u.perfil, s.criada_em, s.ultimo_acesso, s.expira_em, s.ip, s.user_agent
         FROM sessoes s JOIN users u ON u.id = s.user_id
         WHERE s.revogada_em IS NULL AND s.expira_em > ? ORDER BY s.ultimo_acesso DESC`
      )
      .all(new Date().toISOString()) as any[];
    res.json(rows.map((r) => ({ ...r, atual: r.id === req.user!.sessaoId })));
  });

  app.post('/api/admin/sessoes/encerrar-outras', (req, res) => {
    const n = db.prepare('UPDATE sessoes SET revogada_em = CURRENT_TIMESTAMP WHERE revogada_em IS NULL AND id != ?').run(req.user!.sessaoId).changes;
    recordAudit(req, 'REVOGACAO_SESSAO', 'SESSAO', 'todas as outras', null, { sessoes_encerradas: n });
    res.json({ success: true, encerradas: n });
  });

  app.delete('/api/admin/sessoes/:id', (req, res) => {
    const s = db.prepare('SELECT s.id, s.user_id, u.nome FROM sessoes s JOIN users u ON u.id = s.user_id WHERE s.id = ?').get(req.params.id) as any;
    if (!s) return res.status(404).json({ error: 'Sessão não encontrada.' });
    if (s.id === req.user!.sessaoId) return res.status(400).json({ error: 'Para encerrar a sua própria sessão, use "Sair".' });
    revogarSessao(s.id);
    recordAudit(req, 'REVOGACAO_SESSAO', 'SESSAO', s.id.slice(0, 12), null, { user_id: s.user_id, usuario: s.nome });
    res.json({ success: true });
  });

  // ----- Auditoria -----
  function filtrosAuditoria(q: any) {
    const where: string[] = [];
    const params: any[] = [];
    if (q.usuario) { where.push('(user_id = ? OR user_nome LIKE ?)'); params.push(String(q.usuario), `%${q.usuario}%`); }
    if (q.acao) { where.push('acao = ?'); params.push(String(q.acao)); }
    if (q.entidade) { where.push('entidade = ?'); params.push(String(q.entidade)); }
    if (q.de) { where.push('created_at >= ?'); params.push(String(q.de)); }
    if (q.ate) { where.push('created_at <= ?'); params.push(String(q.ate).length === 10 ? `${q.ate} 23:59:59` : String(q.ate)); }
    if (q.q) {
      where.push('(user_nome LIKE ? OR acao LIKE ? OR entidade LIKE ? OR entidade_id LIKE ? OR justificativa LIKE ? OR valor_novo LIKE ?)');
      for (let i = 0; i < 6; i++) params.push(`%${q.q}%`);
    }
    return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
  }

  app.get('/api/admin/auditoria', (req, res) => {
    const { sql, params } = filtrosAuditoria(req.query);
    const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 50));
    const page = Math.max(1, Number(req.query.page) || 1);
    const total = (db.prepare(`SELECT COUNT(*) AS c FROM audit_logs ${sql}`).get(...params) as any).c;
    const itens = db
      .prepare(`SELECT * FROM audit_logs ${sql} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, (page - 1) * pageSize);
    const acoes = db.prepare('SELECT DISTINCT acao FROM audit_logs ORDER BY acao').all().map((r: any) => r.acao);
    const entidades = db.prepare('SELECT DISTINCT entidade FROM audit_logs ORDER BY entidade').all().map((r: any) => r.entidade);
    res.json({ itens, total, page, pageSize, acoes, entidades });
  });

  app.get('/api/admin/auditoria/export', (req, res) => {
    const { sql, params } = filtrosAuditoria(req.query);
    const rows = db.prepare(`SELECT * FROM audit_logs ${sql} ORDER BY created_at DESC LIMIT 50000`).all(...params) as any[];
    const ws = XLSX.utils.json_to_sheet(
      rows.map((r) => {
        const txt = (j?: string | null) => resumirValor(j).map((i) => (i.campo ? `${i.campo}: ${i.valor}` : i.valor)).join(' · ');
        return {
          'Data e hora': fmtDataHora(r.created_at),
          'Quem fez': r.user_nome,
          Perfil: rotuloPerfil(r.user_perfil),
          'O que foi feito': nomeAcao(r.acao),
          Sobre: nomeEntidade(r.entidade),
          Antes: txt(r.valor_anterior),
          Depois: txt(r.valor_novo),
          Motivo: r.justificativa ?? '',
        };
      })
    );
    ws['!cols'] = [{ wch: 18 }, { wch: 24 }, { wch: 16 }, { wch: 42 }, { wch: 22 }, { wch: 50 }, { wch: 50 }, { wch: 40 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Histórico');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=Historico_de_alteracoes.xlsx');
    res.send(buf);
  });
}
