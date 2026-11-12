import {
  Competencia,
  Contract,
  Unit,
  Team,
  Cargo,
  Professional,
  UnidadeQuadro,
  DashboardStats,
  AuditLog,
  User,
  InconsistenciasResumo,
} from '../types';

export const api = {
  // Users & Operators
  getUsers: async (): Promise<User[]> => {
    const res = await fetch('/api/users');
    return res.json();
  },

  getOperadores: async (): Promise<User[]> => {
    const res = await fetch('/api/operadores');
    return res.json();
  },

  login: async (login: string, senha: string): Promise<User> => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, senha }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Falha na autenticação');
    }
    const data = await res.json();
    return data.user;
  },

  createOrUpdateOperador: async (
    operador: { id?: string; nome: string; email: string; cargo: string; senha?: string; unidades_autorizadas?: string },
    currentUser?: { id: string; nome: string }
  ): Promise<User> => {
    const res = await fetch('/api/operadores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...operador,
        user_id: currentUser?.id,
        user_nome: currentUser?.nome,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar operador');
    }
    const data = await res.json();
    return data.user;
  },

  deleteOperador: async (id: string, currentUser?: { id: string; nome: string }) => {
    const res = await fetch(`/api/operadores/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: currentUser?.id,
        user_nome: currentUser?.nome,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao excluir operador');
    }
    return res.json();
  },

  getInconsistencias: async (competenciaId?: string): Promise<InconsistenciasResumo> => {
    const query = competenciaId ? `?competencia_id=${encodeURIComponent(competenciaId)}` : '';
    const res = await fetch(`/api/inconsistencias${query}`);
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao carregar diagnóstico de inconsistências');
    }
    return res.json();
  },

  // Competências
  getCompetencias: async (): Promise<Competencia[]> => {
    const res = await fetch('/api/competencias');
    return res.json();
  },

  createCompetencia: async (data: {
    id: string;
    nome: string;
    ano: number;
    mes: number;
    contrato_id: string;
    meta_versao_id?: string;
    user_id: string;
    user_nome: string;
  }) => {
    const res = await fetch('/api/competencias', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao criar competência');
    }
    return res.json();
  },

  updateCompetenciaStatus: async (
    id: string,
    novo_estado: string,
    user: { id: string; nome: string; perfil: string },
    justificativa?: string
  ) => {
    const res = await fetch(`/api/competencias/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        novo_estado,
        justificativa,
        user_id: user.id,
        user_nome: user.nome,
        user_perfil: user.perfil,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao alterar estado da competência');
    }
    return res.json();
  },

  copiarCompetencia: async (
    targetId: string,
    sourceId: string,
    user: { id: string; nome: string }
  ) => {
    const res = await fetch(`/api/competencias/${targetId}/copiar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source_competencia_id: sourceId,
        user_id: user.id,
        user_nome: user.nome,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao copiar configuração');
    }
    return res.json();
  },

  // Cadastros e Contratos
  getContratos: async (): Promise<Contract[]> => {
    const res = await fetch('/api/contratos');
    return res.json();
  },

  createOrUpdateContrato: async (contract: Partial<Contract> & { user_id: string; user_nome: string }) => {
    const res = await fetch('/api/contratos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(contract),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar contrato');
    }
    return res.json();
  },

  deleteContrato: async (id: string, user: { id: string; nome: string }) => {
    const res = await fetch(`/api/contratos/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user.id, user_nome: user.nome }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao excluir contrato');
    }
    return res.json();
  },

  getContratoMetas: async (contratoId: string) => {
    const res = await fetch(`/api/contratos/${contratoId}/metas`);
    return res.json();
  },

  createContratoMeta: async (contratoId: string, meta: any) => {
    const res = await fetch(`/api/contratos/${contratoId}/metas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(meta),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar meta do plano');
    }
    return res.json();
  },

  deleteContratoMeta: async (contratoId: string, metaId: string, user: { id: string; nome: string }) => {
    const res = await fetch(`/api/contratos/${contratoId}/metas/${metaId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user.id, user_nome: user.nome }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao remover meta do plano');
    }
    return res.json();
  },

  // Termo de Referência (TR)
  saveTermoReferencia: async (contratoId: string, data: any) => {
    const res = await fetch(`/api/contratos/${contratoId}/termo-referencia`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar Termo de Referência');
    }
    return res.json();
  },

  // Termos Aditivos
  createAditivo: async (contratoId: string, data: any) => {
    const res = await fetch(`/api/contratos/${contratoId}/aditivos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar Termo Aditivo');
    }
    return res.json();
  },

  deleteAditivo: async (contratoId: string, aditivoId: string, user: { id: string; nome: string }) => {
    const res = await fetch(`/api/contratos/${contratoId}/aditivos/${aditivoId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user.id, user_nome: user.nome }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao excluir Termo Aditivo');
    }
    return res.json();
  },

  // Termos de Apostilamento
  createApostilamento: async (contratoId: string, data: any) => {
    const res = await fetch(`/api/contratos/${contratoId}/apostilamentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar Apostilamento');
    }
    return res.json();
  },

  deleteApostilamento: async (contratoId: string, apostilamentoId: string, user: { id: string; nome: string }) => {
    const res = await fetch(`/api/contratos/${contratoId}/apostilamentos/${apostilamentoId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user.id, user_nome: user.nome }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao excluir Apostilamento');
    }
    return res.json();
  },

  getUnidades: async (): Promise<Unit[]> => {
    const res = await fetch('/api/unidades');
    return res.json();
  },

  createOrUpdateUnidade: async (unit: Partial<Unit> & { user_id: string; user_nome: string }) => {
    const res = await fetch('/api/unidades', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(unit),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar unidade');
    }
    return res.json();
  },

  getEquipes: async (): Promise<Team[]> => {
    const res = await fetch('/api/equipes');
    return res.json();
  },

  createOrUpdateEquipe: async (team: Partial<Team> & { user_id: string; user_nome: string }) => {
    const res = await fetch('/api/equipes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(team),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar equipe');
    }
    return res.json();
  },

  getCargos: async (): Promise<Cargo[]> => {
    const res = await fetch('/api/cargos');
    return res.json();
  },

  getProfissionais: async (): Promise<Professional[]> => {
    const res = await fetch('/api/profissionais');
    return res.json();
  },

  createOrUpdateProfissional: async (prof: { id?: string; nome_completo: string; situacao?: string; user_id: string; user_nome: string }) => {
    const res = await fetch('/api/profissionais', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prof),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar profissional');
    }
    return res.json();
  },

  // Vínculos Mensais (Unidade / Equipe / Cargo / Competência)
  getVinculos: async (params?: { competencia_id?: string; professional_id?: string }) => {
    const query = new URLSearchParams();
    if (params?.competencia_id) query.append('competencia_id', params.competencia_id);
    if (params?.professional_id) query.append('professional_id', params.professional_id);
    const res = await fetch(`/api/vinculos?${query.toString()}`);
    return res.json();
  },

  createVinculo: async (data: {
    competencia_id: string;
    professional_id: string;
    unit_id: string;
    team_id?: string | null;
    cargo_id: string;
    carga_horaria?: number;
    acs_populacao?: number | null;
    user_id: string;
    user_nome: string;
  }) => {
    const res = await fetch('/api/vinculos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao vincular profissional');
    }
    return res.json();
  },

  deleteVinculo: async (vinculoId: string, user: { id: string; nome: string }) => {
    const res = await fetch(`/api/vinculos/${vinculoId}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user.id, user_nome: user.nome }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao remover vínculo');
    }
    return res.json();
  },

  // Monitoring Grid Dataset
  getQuadro: async (
    competenciaId: string,
    filters?: {
      unidade_id?: string;
      lote_id?: string;
      cargo_id?: string;
      equipe_id?: string;
      search?: string;
      user_perfil?: string;
      authorized_units?: string;
    }
  ): Promise<{ competencia: Competencia; unidades: UnidadeQuadro[] }> => {
    const query = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([k, v]) => {
        if (v) query.append(k, v);
      });
    }
    const res = await fetch(`/api/competencias/${competenciaId}/quadro?${query.toString()}`);
    if (!res.ok) {
      throw new Error('Erro ao carregar quadro de acompanhamento');
    }
    return res.json();
  },

  // Batch save weekly production
  saveProducaoBatch: async (
    competenciaId: string,
    updates: { vinculo_meta_id: string; semana: number; quantidade: number | null }[],
    user: { id: string; nome: string }
  ) => {
    const res = await fetch('/api/producao/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        competencia_id: competenciaId,
        updates,
        user_id: user.id,
        user_nome: user.nome,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar produção');
    }
    return res.json();
  },

  // Save ACS População vinculada
  saveAcsPopulacao: async (
    vinculoId: string,
    competenciaId: string,
    populacao: number | null,
    user: { id: string; nome: string }
  ) => {
    const res = await fetch('/api/acs/populacao', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vinculo_id: vinculoId,
        competencia_id: competenciaId,
        populacao,
        user_id: user.id,
        user_nome: user.nome,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao salvar população do ACS');
    }
    return res.json();
  },

  // Ajustar Meta Mensal
  ajustarMeta: async (
    vinculoMetaId: string,
    novaMeta: number,
    motivo: string,
    user: { id: string; nome: string }
  ) => {
    const res = await fetch('/api/vinculos/meta', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vinculo_meta_id: vinculoMetaId,
        nova_meta: novaMeta,
        motivo,
        user_id: user.id,
        user_nome: user.nome,
      }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Erro ao ajustar meta');
    }
    return res.json();
  },

  // Dashboard Stats
  getDashboardStats: async (competenciaId: string): Promise<DashboardStats> => {
    const res = await fetch(`/api/dashboard/stats?competencia_id=${competenciaId}`);
    return res.json();
  },

  // Audit Logs
  getAuditLogs: async (): Promise<AuditLog[]> => {
    const res = await fetch('/api/auditoria');
    return res.json();
  },
};
