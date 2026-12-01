/** Tradução do histórico de alterações para linguagem do dia a dia. */

const ACOES: Record<string, string> = {
  LOGIN: 'Entrou no sistema',
  LOGOUT: 'Saiu do sistema',
  LOGIN_FALHA: 'Tentou entrar, mas não conseguiu',
  TROCA_SENHA: 'Trocou a própria senha',
  REDEFINICAO_SENHA: 'Gerou uma nova senha para um usuário',
  CADASTRO_USUARIO: 'Cadastrou um usuário',
  ATUALIZACAO_USUARIO: 'Alterou dados de um usuário',
  EXCLUSAO_USUARIO: 'Excluiu um usuário',
  BLOQUEIO_USUARIO: 'Bloqueou um usuário',
  DESBLOQUEIO_USUARIO: 'Desbloqueou um usuário',
  REVOGACAO_SESSAO: 'Desconectou um usuário',
  CRIACAO: 'Cadastrou',
  EDICAO: 'Alterou',
  EXCLUSAO: 'Excluiu',
  CRIACAO_VINCULO: 'Vinculou um profissional',
  EDICAO_VINCULO: 'Alterou um vínculo',
  EXCLUSAO_VINCULO: 'Removeu um vínculo',
  AJUSTE_META_MENSAL: 'Ajustou uma meta do mês',
  ATUALIZACAO_POPULACAO_ACS: 'Atualizou a população de um agente comunitário',
  COPIA_CONFIGURACAO: 'Copiou a configuração de outro mês',
  ALTERACAO_ESTADO_ABERTA: 'Abriu a competência',
  ALTERACAO_ESTADO_ENCERRADA: 'Encerrou a competência',
  ALTERACAO_ESTADO_EM_PREPARACAO: 'Voltou a competência para preparação',
  ATUALIZACAO_TR: 'Atualizou o Termo de Referência',
  CRIACAO_ADITIVO: 'Registrou um aditivo',
  EXCLUSAO_ADITIVO: 'Excluiu um aditivo',
  CRIACAO_APOSTILAMENTO: 'Registrou um apostilamento',
  EXCLUSAO_APOSTILAMENTO: 'Excluiu um apostilamento',
  CRIACAO_META_PLANO: 'Incluiu uma meta no plano de trabalho',
  EXCLUSAO_META_PLANO: 'Removeu uma meta do plano de trabalho',
  EXCLUSAO_CONTRATO: 'Excluiu um contrato',
  CRIACAO_ENQUADRAMENTO: 'Enquadrou um profissional em um contrato',
  EDICAO_ENQUADRAMENTO: 'Alterou o enquadramento de um profissional',
  EXCLUSAO_ENQUADRAMENTO: 'Removeu o enquadramento de um profissional',
  EXPORTACAO_PLANILHA: 'Baixou a planilha de produção',
  EXPORTACAO_CSV: 'Baixou o arquivo CSV de produção',
  EXPORTACAO_BANCO: 'Exportou dados do banco (CSV)',
  ALTERACAO_PRODUCAO: 'Alterou um valor de produção já preenchido',
  REDEFINICAO_SENHA_PROPRIA: 'Gerou uma senha temporária para si',
  ATUALIZACAO_CONTA: 'Atualizou os próprios dados de conta',
  IMPORTACAO_PRODUCAO: 'Importou um arquivo de produção',
  BACKUP_BANCO: 'Gerou uma cópia de segurança do banco',
  EXPORTACAO_PDF: 'Baixou o relatório em PDF',
};

const ENTIDADES: Record<string, string> = {
  SISTEMA: 'Acesso ao sistema', USER: 'Usuário', SESSAO: 'Acesso de usuário', COMPETENCIA: 'Competência', UNIDADE: 'Unidade', EQUIPE: 'Equipe',
  CARGO: 'Cargo', PROFISSIONAL: 'Profissional', VINCULO_MENSAL: 'Vínculo', VINCULO_META: 'Meta do mês', ACS_POPULACAO: 'População do ACS',
  CONTRATO: 'Contrato', TERMO_REFERENCIA: 'Termo de Referência', TERMO_ADITIVO: 'Aditivo', TERMO_APOSTILAMENTO: 'Apostilamento',
  META_PLANO_TRABALHO: 'Plano de trabalho', ENQUADRAMENTO: 'Enquadramento',
};

const CAMPOS: Record<string, string> = {
  nome: 'Nome', nome_completo: 'Nome', cbo: 'CBO', cnes: 'CNES', ine: 'INE', tipo: 'Tipo', situacao: 'Situação', estado: 'Situação',
  cargo: 'Cargo', cargo_id: 'Cargo', unit_id: 'Unidade', unidade: 'Unidade', unidade_id: 'Unidade', team_id: 'Equipe', carga_horaria: 'Carga horária',
  profissional: 'Profissional', competencia: 'Competência', login: 'Login', motivo: 'Motivo', origem: 'Copiado de', vinculos_copiados: 'Vínculos copiados',
  is_acs: 'Agente comunitário', populacao: 'População', linhas: 'Linhas', contrato_id: 'Contrato', data_inicio: 'Início', data_fim: 'Fim',
  plano_trabalho_ref: 'Item do plano', observacao: 'Observação', sessoes_encerradas: 'Acessos encerrados', ativo: 'Ativo', equipes: 'Equipes',
  vinculos: 'Vínculos', metas: 'Metas', atividade: 'Atividade', semana: 'Semana', producao: 'Produção', email_contato: 'E-mail', telefone: 'Telefone', producoes: 'Lançamentos', bloqueou: 'Conta bloqueada', numero: 'Número', perfil: 'Perfil',
};

const OCULTOS = new Set(['id', 'timestamp', 'professional_id', 'contract_id', 'termo_referencia_id', 'aditivo_id', 'apostilamento_id', 'competencias_encerradas', 'bloqueado', 'motivo_bloqueio', 'vinculos_sem_equipe', 'itens_plano', 'enquadramentos', 'producoes', 'populacoes']);
const VALORES: Record<string, string> = { ativo: 'Ativo', inativo: 'Inativo', aberta: 'Aberta', encerrada: 'Encerrada', em_preparacao: 'Em preparação', dev: 'Administrador', padrao: 'Padrão', ESF: 'ESF', ESB: 'ESB' };

const titulo = (s: string) => { const t = s.toLowerCase().replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };

export const nomeAcao = (c: string) => ACOES[c] ?? (c.startsWith('EXCLUSAO_') && c.endsWith('_CASCATA') ? `Excluiu ${nomeEntidade(c.slice(9, -8)).toLowerCase()} e tudo que dependia dele` : titulo(c));
export const nomeEntidade = (c: string) => ENTIDADES[c] ?? titulo(c);

function valorSimples(v: unknown): string {
  if (v === null || v === undefined || v === '') return 'vazio';
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  if (typeof v === 'number') return v.toLocaleString('pt-BR');
  if (typeof v === 'string') return VALORES[v] ?? v;
  if (Array.isArray(v)) return v.map(valorSimples).join(', ') || 'vazio';
  return Object.entries(v as object).map(([k, x]) => `${CAMPOS[k] ?? titulo(k)}: ${valorSimples(x)}`).join('; ');
}

/** Converte o JSON guardado no histórico em itens "Campo: valor" legíveis. */
export function resumirValor(json?: string | null): { campo: string; valor: string }[] {
  if (!json) return [];
  let dado: unknown;
  try { dado = JSON.parse(json); } catch { return [{ campo: '', valor: json }]; }
  if (dado === null || typeof dado !== 'object' || Array.isArray(dado)) return [{ campo: '', valor: valorSimples(dado) }];
  return Object.entries(dado as Record<string, unknown>)
    .filter(([k, v]) => !OCULTOS.has(k) && v !== undefined && !(typeof v === 'number' && v === 0 && ['equipes', 'vinculos', 'metas'].includes(k)))
    .map(([k, v]) => ({ campo: CAMPOS[k] ?? titulo(k), valor: valorSimples(v) }));
}
