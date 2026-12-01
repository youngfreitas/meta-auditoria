/** Matriz de permissões compartilhada entre servidor (aplicação) e cliente (exibição). */

export const PERFIS = ['operador', 'auditor', 'acompanhamento'] as const;
export type Perfil = (typeof PERFIS)[number];

export type Permissao =
  | 'admin.usuarios' // Administração: usuários, perfis, sessões, auditoria, dados
  | 'contrato.editar' // contratos, aditivos, apostilamentos, TR, plano de trabalho
  | 'cadastro.rede' // unidades, profissionais, vínculos, cargos, metas dos cargos
  | 'competencia.criar'
  | 'competencia.gerir' // abrir/encerrar competência
  | 'competencia.reabrir' // reabrir competência encerrada
  | 'producao.lancar' // lançar produção e população ACS, um a um
  | 'producao.importar' // importar arquivo de produção
  | 'meta.ajustar';

const MATRIZ: Record<Permissao, readonly Perfil[]> = {
  'admin.usuarios': ['operador'],
  'contrato.editar': ['operador'],
  'cadastro.rede': ['operador', 'auditor'],
  'competencia.criar': ['operador', 'auditor'],
  'competencia.gerir': ['operador', 'auditor'],
  'competencia.reabrir': ['operador'],
  'producao.lancar': ['operador', 'auditor', 'acompanhamento'],
  'producao.importar': ['operador', 'auditor'],
  'meta.ajustar': ['operador', 'auditor'],
};

export const ROTULO_PERMISSAO: Record<Permissao, string> = {
  'producao.lancar': 'Lançar produção nas telas',
  'producao.importar': 'Importar arquivo de produção',
  'meta.ajustar': 'Ajustar metas',
  'cadastro.rede': 'Cadastrar unidades, equipes, cargos e profissionais',
  'competencia.criar': 'Criar competências',
  'competencia.gerir': 'Abrir e encerrar competências',
  'competencia.reabrir': 'Reabrir competências encerradas',
  'contrato.editar': 'Editar contratos, aditivos e plano de trabalho',
  'admin.usuarios': 'Acessar o Admin (usuários, dados e histórico)',
};

export const ROTULO_PERFIL: Record<Perfil, string> = {
  operador: 'Operador',
  auditor: 'Auditor',
  acompanhamento: 'Acompanhamento',
};

export const DESCRICAO_PERFIL: Record<Perfil, string> = {
  operador: 'Acesso total, incluindo contratos e a aba Administração.',
  auditor: 'Cadastros da rede, competências e ajuste de metas; não edita contratos nem administra usuários.',
  acompanhamento: 'Consulta, lançamento de produção e relatórios; não importa arquivos.',
};

export function ehPerfil(v: unknown): v is Perfil {
  return typeof v === 'string' && (PERFIS as readonly string[]).includes(v);
}

export function pode(perfil: string | null | undefined, permissao: Permissao): boolean {
  return ehPerfil(perfil) && MATRIZ[permissao].includes(perfil);
}

/** Rótulo para perfis atuais e legados (`dev` = Operador, `padrao` = Acompanhamento). */
export function rotuloPerfil(perfil: string | null | undefined): string {
  if (!perfil) return '';
  if (ehPerfil(perfil)) return ROTULO_PERFIL[perfil];
  if (perfil === 'dev') return ROTULO_PERFIL.operador;
  if (perfil === 'padrao') return ROTULO_PERFIL.acompanhamento;
  return perfil;
}
