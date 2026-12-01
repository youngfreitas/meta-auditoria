import {
  UserPerfil,
  PreviaNovaCompetencia,
  MetasDoCargo,
  MetaAvulsa,
  ImpactoMetasCargo,
  MetaPrevia,
  AuditFiltro,
  AuditoriaPagina,
  Cargo,
  Competencia,
  Contract,
  DashboardStats,
  VisaoContrato,
  Enquadramento,
  ImpactoExclusao,
  ProfissionalEnquadrado,
  TipoCadastro,
  Vinculo,
  Equipe,
  InconsistenciasResumo,
  Professional,
  Sessao,
  Unit,
  UnidadeQuadro,
  User,
  UsuarioAdmin,
} from '../types';

/** Identidade do autor: ignorada. O servidor sempre usa o usuário da sessão. */
type Autor = { id?: string; nome?: string; perfil?: string } | null | undefined;
type SemAutor<T> = Omit<T, 'user_id' | 'user_nome'> & { user_id?: string; user_nome?: string };

/** Baixa um arquivo gerado pelo servidor; mostra a mensagem real do servidor se algo falhar. */
export async function baixarArquivo(url: string, nomePadrao: string, corpo?: unknown, verificar?: (res: Response) => void): Promise<string> {
  const res = await fetch(url, corpo === undefined ? { credentials: 'same-origin' } : {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
  });
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event('auth:expirada'));
    let msg = 'Não foi possível gerar o arquivo. Tente novamente.';
    try { const j = await res.json(); if (j?.error) msg = j.error; } catch {}
    throw new ApiError(msg, res.status);
  }
  verificar?.(res);
  const cd = res.headers.get('content-disposition') || '';
  const nome = decodeURIComponent(/filename="?([^";]+)"?/i.exec(cd)?.[1] || nomePadrao);
  const blob = await res.blob();
  const link = document.createElement('a');
  const obj = URL.createObjectURL(blob);
  link.href = obj; link.download = nome; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(obj), 2000);
  return nome;
}

export const EVENTO_SESSAO_EXPIRADA = 'auth:expirada';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

// Campos de identidade nunca saem do navegador (defesa em profundidade).
const CAMPOS_IDENTIDADE = ['user_id', 'user_nome', 'user_perfil', 'authorized_units'];

function limparIdentidade<T>(body: T): T {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const copia: any = { ...(body as any) };
    for (const c of CAMPOS_IDENTIDADE) delete copia[c];
    return copia;
  }
  return body;
}

async function request<T = any>(
  url: string,
  opts: { method?: string; body?: unknown; erro?: string; semAvisoDeSessao?: boolean } = {}
): Promise<T> {
  const method = opts.method || 'GET';
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(limparIdentidade(opts.body ?? {})),
  });
  if (!res.ok) {
    if (res.status === 401 && !opts.semAvisoDeSessao) {
      window.dispatchEvent(new Event(EVENTO_SESSAO_EXPIRADA));
    }
    let msg = opts.erro || 'Erro na requisição';
    try {
      const err = await res.json();
      if (err?.error) msg = err.error;
    } catch {}
    throw new ApiError(msg, res.status);
  }
  const tipo = res.headers.get('content-type') || '';
  return (tipo.includes('application/json') ? res.json() : res.blob()) as Promise<T>;
}

const qs = (params: Record<string, unknown>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
  });
  const s = q.toString();
  return s ? `?${s}` : '';
};

export const auth = {
  me: async (): Promise<User | null> => {
    try {
      const data = await request<{ user: User }>('/api/auth/me', { semAvisoDeSessao: true });
      return data.user;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null;
      throw e;
    }
  },
  login: async (login: string, senha: string): Promise<User> => {
    const data = await request<{ user: User }>('/api/auth/login', {
      method: 'POST', body: { login, senha }, semAvisoDeSessao: true, erro: 'Falha na autenticação',
    });
    return data.user;
  },
  logout: () => request('/api/auth/logout', { method: 'POST', semAvisoDeSessao: true }),
  atualizarConta: (dados: { nome: string; email_contato: string; telefone: string }) =>
    request<{ user: User }>('/api/auth/conta', { method: 'PUT', body: dados }),
  gerarSenha: () => request<{ senha_temporaria: string }>('/api/auth/gerar-senha', { method: 'POST' }),
  trocarSenha: (senha_atual: string, nova_senha: string) =>
    request('/api/auth/trocar-senha', { method: 'POST', body: { senha_atual, nova_senha } }),
};

export interface NovoUsuario { nome: string; email: string; cargo: string; perfil?: UserPerfil; senha?: string; unidades_autorizadas?: string }

export interface MetaImportada { meta_id: string; modo: string }
export interface RegistroImportacao {
  id: string; criada_em: string; competencia_id: string; competencia_nome: string | null; arquivo_nome: string;
  impressao: string; usuario_nome: string; valores: number; populacoes: number; metas: MetaImportada[];
}

export interface EventoAdmin { id: string; created_at: string; user_nome: string; acao: string; entidade?: string; ip?: string | null }
export interface ResumoAdmin {
  usuarios: { total: number; ativos: number; bloqueados: number; troca_pendente: number; sem_acesso: number };
  sessoes_ativas: number; falhas_login_7d: number; alteracoes_7d: number;
  banco: { bytes: number; tabelas: number; copias: { nome: string; bytes: number; criada_em: string }[] };
  por_usuario: { nome: string; acoes: number }[];
  recentes: EventoAdmin[]; seguranca: EventoAdmin[];
}

export const admin = {
  getResumo: () => request<ResumoAdmin>('/api/admin/resumo'),
  criarCopia: () => request<{ nome: string }>('/api/admin/dados/copia', { method: 'POST' }),
  verificarIntegridade: () => request<{ problemas: string[]; orfaos: number }>('/api/admin/dados/integridade'),
  encerrarOutrasSessoes: () => request<{ encerradas: number }>('/api/admin/sessoes/encerrar-outras', { method: 'POST' }),
  getUsuarios: () => request<UsuarioAdmin[]>('/api/admin/usuarios'),
  criarUsuario: (u: NovoUsuario) =>
    request<{ user: User; senha_temporaria: string }>('/api/admin/usuarios', { method: 'POST', body: u }),
  atualizarUsuario: (id: string, u: Partial<NovoUsuario>) =>
    request<{ user: User }>(`/api/admin/usuarios/${id}`, { method: 'PUT', body: u }),
  alterarPerfil: (id: string, perfil: UserPerfil) =>
    request<{ user: User }>(`/api/admin/usuarios/${id}/perfil`, { method: 'PUT', body: { perfil } }),
  excluirUsuario: (id: string) => request(`/api/admin/usuarios/${id}`, { method: 'DELETE' }),
  bloquear: (id: string, justificativa?: string) =>
    request(`/api/admin/usuarios/${id}/bloquear`, { method: 'POST', body: { justificativa } }),
  desbloquear: (id: string) => request(`/api/admin/usuarios/${id}/desbloquear`, { method: 'POST' }),
  redefinirSenha: (id: string) =>
    request<{ senha_temporaria: string }>(`/api/admin/usuarios/${id}/redefinir-senha`, { method: 'POST' }),
  getTabelasBanco: () => request<{ nome: string; linhas: number; colunas: number }[]>('/api/admin/dados/tabelas'),
  getSessoes: () => request<Sessao[]>('/api/admin/sessoes'),
  encerrarSessao: (id: string) => request(`/api/admin/sessoes/${id}`, { method: 'DELETE' }),
  getAuditoria: (f: AuditFiltro = {}) => request<AuditoriaPagina>(`/api/admin/auditoria${qs({ ...f })}`),
  exportarAuditoria: (f: AuditFiltro = {}) =>
    request<Blob>(`/api/admin/auditoria/export${qs({ ...f, page: undefined, pageSize: undefined })}`),
};

export const api = {
  getInconsistencias: (competenciaId?: string): Promise<InconsistenciasResumo> =>
    request(`/api/inconsistencias${qs({ competencia_id: competenciaId })}`, { erro: 'Erro ao carregar diagnóstico de inconsistências' }),

  // Competências
  getVisaoGeral: (): Promise<VisaoContrato[]> => request('/api/visao-geral', { erro: 'Erro ao carregar a visão geral' }),

  getCompetencias: (): Promise<Competencia[]> => request('/api/competencias'),

  createCompetencia: (data: SemAutor<{ id: string; nome: string; ano: number; mes: number; contrato_id: string; meta_versao_id?: string }>) =>
    request('/api/competencias', { method: 'POST', body: data, erro: 'Erro ao criar competência' }),

  updateCompetenciaStatus: (id: string, novo_estado: string, _user?: Autor, justificativa?: string) =>
    request(`/api/competencias/${id}/status`, { method: 'PUT', body: { novo_estado, justificativa }, erro: 'Erro ao alterar estado da competência' }),

  copiarCompetencia: (targetId: string, sourceId: string, _user?: Autor) =>
    request(`/api/competencias/${targetId}/copiar`, { method: 'POST', body: { source_competencia_id: sourceId }, erro: 'Erro ao copiar configuração' }),

  // Cadastros e Contratos
  getContratos: (): Promise<Contract[]> => request('/api/contratos'),

  createOrUpdateContrato: (contract: SemAutor<Partial<Contract>>) =>
    request('/api/contratos', { method: 'POST', body: contract, erro: 'Erro ao salvar contrato' }),

  deleteContrato: (id: string, _user?: Autor) =>
    request(`/api/contratos/${id}`, { method: 'DELETE', erro: 'Erro ao excluir contrato' }),

  getContratoMetas: (contratoId: string) => request(`/api/contratos/${contratoId}/metas`),

  createContratoMeta: (contratoId: string, meta: any) =>
    request(`/api/contratos/${contratoId}/metas`, { method: 'POST', body: meta, erro: 'Erro ao salvar meta do plano' }),

  updateContratoMeta: (contratoId: string, metaId: string, meta: { descricao_atividade: string; periodicidade: string; quantidade_referencia: number | null; user_id?: string; user_nome?: string }) =>
    request(`/api/contratos/${contratoId}/metas/${metaId}`, { method: 'PUT', body: meta, erro: 'Erro ao editar meta do plano' }),

  deleteContratoMeta: (contratoId: string, metaId: string, _user?: Autor) =>
    request(`/api/contratos/${contratoId}/metas/${metaId}`, { method: 'DELETE', erro: 'Erro ao remover meta do plano' }),

  // Termo de Referência (TR)
  saveTermoReferencia: (contratoId: string, data: any) =>
    request(`/api/contratos/${contratoId}/termo-referencia`, { method: 'PUT', body: data, erro: 'Erro ao salvar Termo de Referência' }),

  // Termos Aditivos
  createAditivo: (contratoId: string, data: any) =>
    request(`/api/contratos/${contratoId}/aditivos`, { method: 'POST', body: data, erro: 'Erro ao salvar Termo Aditivo' }),

  deleteAditivo: (contratoId: string, aditivoId: string, _user?: Autor) =>
    request(`/api/contratos/${contratoId}/aditivos/${aditivoId}`, { method: 'DELETE', erro: 'Erro ao excluir Termo Aditivo' }),

  // Termos de Apostilamento
  createApostilamento: (contratoId: string, data: any) =>
    request(`/api/contratos/${contratoId}/apostilamentos`, { method: 'POST', body: data, erro: 'Erro ao salvar Apostilamento' }),

  deleteApostilamento: (contratoId: string, apostilamentoId: string, _user?: Autor) =>
    request(`/api/contratos/${contratoId}/apostilamentos/${apostilamentoId}`, { method: 'DELETE', erro: 'Erro ao excluir Apostilamento' }),

  getEquipes: (unitId?: string): Promise<Equipe[]> => request(`/api/equipes${qs({ unit_id: unitId })}`),

  createOrUpdateEquipe: (equipe: SemAutor<Partial<Equipe>>) =>
    request('/api/equipes', { method: 'POST', body: equipe, erro: 'Erro ao salvar equipe' }),

  getUnidades: (): Promise<Unit[]> => request('/api/unidades'),

  createOrUpdateUnidade: (unit: SemAutor<Partial<Unit>>) =>
    request('/api/unidades', { method: 'POST', body: unit, erro: 'Erro ao salvar unidade' }),



  getPreviaNovaCompetencia: (contratoId: string, ano: number, mes: number): Promise<PreviaNovaCompetencia> =>
    request(`/api/competencias/nova/previa?contrato_id=${encodeURIComponent(contratoId)}&ano=${ano}&mes=${mes}`),

  criarCompetenciaNova: (body: { contrato_id: string; ano: number; mes: number; semanas: { data_inicio: string; data_fim: string }[] }): Promise<{ id: string; nome: string; vinculos_importados: number }> =>
    request('/api/competencias/nova', { method: 'POST', body, erro: 'Erro ao criar a competência' }),

  salvarSemanas: (competenciaId: string, semanas: { numero?: number; data_inicio: string; data_fim: string }[]) =>
    request(`/api/competencias/${competenciaId}/semanas`, { method: 'PUT', body: { semanas }, erro: 'Erro ao salvar as semanas' }),

  getCargos: (): Promise<Cargo[]> => request('/api/cargos'),

  getMetasDoCargo: (cargoId: string, contratoId: string, loteId: string, modeloId?: string): Promise<MetasDoCargo> =>
    request(`/api/cargos/${cargoId}/metas?contrato_id=${encodeURIComponent(contratoId)}&lote_id=${encodeURIComponent(loteId)}${modeloId ? `&modelo_id=${encodeURIComponent(modeloId)}` : ''}`),

  salvarMetasDoCargo: (cargoId: string, body: {
    contrato_id: string; lote_id: string; modelo_id: string; item_ids: string[]; avulsas: MetaAvulsa[]; simular?: boolean;
  }): Promise<ImpactoMetasCargo> =>
    request(`/api/cargos/${cargoId}/metas`, { method: 'PUT', body, erro: 'Erro ao salvar as metas do cargo' }),

  getPreviaMetas: (p: { competencia_id: string; unit_id: string; cargo_id: string; carga_horaria: number; vinculo_id?: string }): Promise<{ metas: MetaPrevia[]; arquivadas: { descricao: string }[] }> =>
    request(`/api/vinculos/previa-metas?${new URLSearchParams({ ...p, carga_horaria: String(p.carga_horaria) } as Record<string, string>).toString()}`),

  salvarCargo: (cargo: { id?: string; nome: string; cbo: string }) =>
    request('/api/cargos', { method: 'POST', body: cargo, erro: 'Erro ao salvar cargo' }),

  // Exclusão em cascata com confirmação digitada
  getImpactoExclusao: (tipo: TipoCadastro, id: string): Promise<ImpactoExclusao> =>
    request(`/api/cadastros/${tipo}/${id}/impacto`, { erro: 'Erro ao calcular impacto da exclusão' }),

  excluirCadastro: (tipo: TipoCadastro, id: string, confirmacao: string) =>
    request(`/api/cadastros/${tipo}/${id}`, { method: 'DELETE', body: { confirmacao }, erro: 'Erro ao excluir' }),

  // Enquadramento contratual do profissional
  getEnquadramentos: (profissionalId: string): Promise<Enquadramento[]> =>
    request(`/api/profissionais/${profissionalId}/enquadramentos`),

  salvarEnquadramento: (profissionalId: string, data: Partial<Enquadramento>) =>
    request(`/api/profissionais/${profissionalId}/enquadramentos`, { method: 'POST', body: data, erro: 'Erro ao salvar enquadramento' }),

  excluirEnquadramento: (id: string) =>
    request(`/api/enquadramentos/${id}`, { method: 'DELETE', erro: 'Erro ao remover enquadramento' }),

  getProfissionaisDoContrato: (contratoId: string): Promise<ProfissionalEnquadrado[]> =>
    request(`/api/contratos/${contratoId}/profissionais`),

  getProfissionais: (): Promise<Professional[]> => request('/api/profissionais'),

  createOrUpdateProfissional: (prof: SemAutor<{ id?: string; nome_completo: string; situacao?: string }>) =>
    request('/api/profissionais', { method: 'POST', body: prof, erro: 'Erro ao salvar profissional' }),

  // Vínculos Mensais (Unidade / Equipe / Cargo / Competência)
  getVinculos: (params?: { competencia_id?: string; professional_id?: string }): Promise<Vinculo[]> =>
    request(`/api/vinculos${qs({ ...params })}`),

  createVinculo: (data: SemAutor<{
    competencia_id: string;
    professional_id: string;
    unit_id: string;
    cargo_id: string;
    carga_horaria?: number;
    acs_populacao?: number | null;
    team_id?: string | null;
  }>) => request('/api/vinculos', { method: 'POST', body: data, erro: 'Erro ao vincular profissional' }),

  updateVinculo: (id: string, data: SemAutor<{
    unit_id?: string;
    cargo_id?: string;
    carga_horaria?: number;
    acs_populacao?: number | null;
    team_id?: string | null;
  }>) => request(`/api/vinculos/${id}`, { method: 'PUT', body: data, erro: 'Erro ao editar vínculo' }),

  deleteVinculo: (vinculoId: string, _user?: Autor) =>
    request(`/api/vinculos/${vinculoId}`, { method: 'DELETE', erro: 'Erro ao remover vínculo' }),

  // Monitoring Grid Dataset
  getSemanas: (competenciaId: string): Promise<{ numero: number; data_inicio: string; data_fim: string }[]> =>
    request(`/api/competencias/${competenciaId}/semanas`),
  getQuadro: (
    competenciaId: string,
    filters?: { unidade_id?: string; lote_id?: string; cargo_id?: string; search?: string }
  ): Promise<{ competencia: Competencia; semanas: { numero: number; data_inicio: string; data_fim: string }[]; unidades: UnidadeQuadro[] }> =>
    request(`/api/competencias/${competenciaId}/quadro${qs({ ...filters })}`, { erro: 'Erro ao carregar quadro de acompanhamento' }),

  // Batch save weekly production
  saveProducaoBatch: (
    competenciaId: string,
    updates: { vinculo_meta_id: string; semana: number; quantidade: number | null }[],
    _user?: Autor
  ) => request('/api/producao/batch', { method: 'POST', body: { competencia_id: competenciaId, updates }, erro: 'Erro ao salvar produção' }),

  /** Grava a produção aprovada na importação e registra o arquivo (mesma transação). */
  gravarImportacao: (competenciaId: string, updates: unknown[], importacao: { impressao: string; arquivo_nome: string; populacoes: number; metas: MetaImportada[] }) =>
    request('/api/producao/batch', { method: 'POST', body: { competencia_id: competenciaId, updates, importacao }, erro: 'Erro ao gravar a importação' }),

  getImportacoes: (competenciaId: string, impressao = '') =>
    request<RegistroImportacao[]>(`/api/importacoes${qs({ competencia_id: competenciaId, impressao })}`),

  // Save ACS População vinculada
  saveAcsPopulacao: (vinculoId: string, competenciaId: string, populacao: number | null, _user?: Autor) =>
    request('/api/acs/populacao', { method: 'POST', body: { vinculo_id: vinculoId, competencia_id: competenciaId, populacao }, erro: 'Erro ao salvar população do ACS' }),

  // Ajustar Meta Mensal
  ajustarMeta: (vinculoMetaId: string, novaMeta: number, motivo: string, _user?: Autor) =>
    request('/api/vinculos/meta', { method: 'PUT', body: { vinculo_meta_id: vinculoMetaId, nova_meta: novaMeta, motivo }, erro: 'Erro ao ajustar meta' }),

  // Dashboard Stats
  getDashboardStats: (competenciaId: string): Promise<DashboardStats> =>
    request(`/api/dashboard/stats${qs({ competencia_id: competenciaId })}`),
};
