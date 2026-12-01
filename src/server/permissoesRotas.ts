import type { NextFunction, Request, Response } from 'express';
import { pode, type Permissao } from '../domain/permissoes';

/** `null` = qualquer usuário logado. Primeira regra que casar vence; mutação sem regra é negada. */
type Regra = [metodo: string, caminho: RegExp, permissao: Permissao | null];

export const REGRAS: Regra[] = [
  ['*', /^\/api\/admin(\/|$)/, 'admin.usuarios'],
  ['POST', /^\/api\/competencias\/[^/]+\/copiar$/, 'competencia.criar'],
  ['POST', /^\/api\/competencias\/nova$/, 'competencia.criar'],
  ['PUT', /^\/api\/competencias\/[^/]+\/semanas$/, 'competencia.gerir'],
  ['POST', /^\/api\/competencias$/, 'competencia.criar'],
  ['PUT', /^\/api\/competencias\/[^/]+\/status$/, 'competencia.gerir'],
  ['*', /^\/api\/contratos(\/|$)/, 'contrato.editar'],
  ['POST', /^\/api\/export\/producao$/, null], // exportação é leitura: qualquer perfil
  ['*', /^\/api\/importacoes(\/|$)/, 'producao.importar'],
  ['POST', /^\/api\/producao\/batch$/, 'producao.lancar'],
  ['POST', /^\/api\/acs\/populacao$/, 'producao.lancar'],
  ['PUT', /^\/api\/vinculos\/meta$/, 'meta.ajustar'],
  ['*', /^\/api\/(unidades|equipes|cargos|profissionais|vinculos|enquadramentos|cadastros)(\/|$)/, 'cadastro.rede'],
];

export function permissaoExigida(metodo: string, caminho: string): Permissao | null | undefined {
  for (const [m, re, p] of REGRAS) {
    if ((m === '*' || m === metodo) && re.test(caminho)) return p;
  }
  return undefined;
}

/** Guarda central: leituras só exigem login (exceto Admin e importações); o resto exige a permissão da rota. */
export function guardaPermissoes(req: Request, res: Response, next: NextFunction) {
  const metodo = req.method.toUpperCase();
  const leitura = ['GET', 'HEAD', 'OPTIONS'].includes(metodo);
  const caminho = req.originalUrl.split('?')[0];
  const exigida = permissaoExigida(metodo, caminho);
  // Rotas admin (inclusive leitura) e mutações; as demais leituras passam.
  if (leitura && !(exigida && /^\/api\/(admin|importacoes)(\/|$)/.test(caminho))) return next();
  if (exigida === undefined) return res.status(403).json({ error: 'Operação não permitida para o seu perfil.' });
  if (exigida && !pode(req.user?.perfil, exigida)) {
    return res.status(403).json({ error: 'Seu perfil não tem permissão para esta ação.' });
  }
  next();
}
