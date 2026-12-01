export type CompetenciaEstado = 'em_preparacao' | 'aberta' | 'encerrada';
import type { Perfil } from '../domain/permissoes';
export type UserPerfil = Perfil;

export interface User {
  id: string;
  nome: string;
  email: string; // Login de acesso ao sistema
  cargo: string;
  perfil: UserPerfil;
  ativo: number; // 0 = bloqueado pelo dev
  trocar_senha: number; // 1 = precisa definir nova senha antes de usar o sistema
  ultimo_login?: string | null;
  unidades_autorizadas?: string; // JSON array
  email_contato?: string;
  telefone?: string;
}

/** Usuário na listagem administrativa (/api/admin/usuarios). */
export interface UsuarioAdmin extends User {
  bloqueado: boolean; // bloqueio temporário por tentativas falhas
  bloqueado_ate?: string | null;
  criado_em?: string;
  sessoes_ativas: number;
}

export interface Sessao {
  id: string;
  user_id: string;
  user_nome: string;
  login: string;
  perfil: UserPerfil;
  criada_em: string;
  ultimo_acesso: string;
  expira_em: string;
  ip?: string | null;
  user_agent?: string | null;
  atual: boolean;
}

export interface AuditFiltro {
  usuario?: string;
  acao?: string;
  entidade?: string;
  de?: string;
  ate?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditoriaPagina {
  itens: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  acoes: string[];
  entidades: string[];
}

export interface ContractLot {
  id: string;
  contract_id: string;
  numero: string;
  area: string;
}

export type ContractTipo = 'contrato_gestao' | 'convenio' | 'termo_parceria' | 'contrato_servico';
export type StatusVigencia = 'vigente' | 'em_renovacao' | 'encerrado';

export interface MetaModeloItem {
  id: string;
  modelo_id?: string;
  contrato_id?: string;
  cargo_id?: string | null;
  cargo_nome?: string;
  codigo_atividade: string;
  descricao_atividade: string;
  natureza: 'individual' | 'servico';
  periodicidade: 'semanal' | 'mensal';
  quantidade_referencia: number | null;
  is_total_resumo: number;
  ordem: number;
  lote_id?: string | null;
  /** Código do serviço do plano (APS, EMULTI, CEO, CAPS_AD...); nulo = qualquer serviço. */
  servico?: string | null;
  /** Carga horária semanal de referência; nulo = qualquer carga. */
  carga_horaria_ref?: number | null;
  unidade_medida?: string | null;
  observacao?: string | null;
  fonte_pagina?: string | null;
}

/** Versão do plano de trabalho (contrato original ou aditivo). */
export interface MetaModelo {
  id: string;
  versao: string;
  descricao: string;
  vigencia_inicio: string;
  vigencia_fim: string;
  contrato_id?: string;
  /** Nulo para o plano original. */
  aditivo_id?: string | null;
  fonte_documento?: string | null;
  itens: MetaModeloItem[];
}

export interface MetaQualitativa {
  id: string;
  modelo_id: string;
  lote_id?: string | null;
  grupo?: string | null;
  meta: string;
  indicador?: string | null;
  ano_1?: string | null;
  valor_ano_1?: string | null;
  ano_2?: string | null;
  valor_ano_2?: string | null;
  fonte_pagina?: string | null;
  ordem: number;
}

export interface IndicadorPlano {
  id: string;
  modelo_id: string;
  codigo: string;
  titulo: string;
  descricao?: string | null;
  criterios: string[];
  fonte_pagina?: string | null;
}

export interface TermoReferencia {
  id: string;
  contract_id: string;
  numero_tr: string;
  data_aprovacao?: string;
  responsavel_elaboracao?: string;
  objeto_detalhado?: string;
  justificativa_interesse_publico?: string;
  diretrizes_atendimento?: string;
  criterios_avaliacao?: string;
  matriz_riscos?: string;
  link_documento?: string;
  created_at?: string;
  updated_at?: string;
}

export type AditivoTipo =
  | 'prorrogacao_vigencia'
  | 'acrescimo_valor'
  | 'supressao_valor'
  | 'alteracao_qualitativa'
  | 'reequilibrio'
  | 'misto';

export interface TermoAditivo {
  id: string;
  contract_id: string;
  numero: string;
  tipo: AditivoTipo;
  data_assinatura: string;
  vigencia_inicio?: string;
  vigencia_fim?: string;
  valor_acrescimo?: number;
  valor_supressao?: number;
  novo_valor_global?: number;
  novo_valor_mensal?: number;
  parecer_juridico?: string;
  publicacao_diario?: string;
  objeto_justificativa: string;
  created_at?: string;
}

export type ApostilamentoTipo =
  | 'reajuste_indice'
  | 'repactuacao'
  | 'dotacao_orcamentaria'
  | 'atualizacao_cadastral'
  | 'outro';

export interface TermoApostilamento {
  id: string;
  contract_id: string;
  numero: string;
  tipo: ApostilamentoTipo;
  data_emissao: string;
  indice_reajuste?: string;
  percentual_reajuste?: number;
  impacto_financeiro_mensal?: number;
  dotacao_orcamentaria?: string;
  descricao: string;
  responsavel_registro?: string;
  created_at?: string;
}

export interface Contract {
  id: string;
  numero_processo: string;
  titulo: string;
  tipo?: ContractTipo;
  entidade?: string;
  cnpj?: string;
  cnes_entidade?: string | null;
  gestor_responsavel?: string | null;
  /** Vazio quando ainda não informado (ver campos_pendentes). */
  vigencia_inicio: string;
  vigencia_fim: string;
  status_vigencia?: StatusVigencia;
  valor_global?: number | null;
  valor_mensal?: number | null;
  /** Campos que não puderam ser lidos dos documentos e aguardam confirmação. */
  campos_pendentes?: string[];
  documento_referencia?: string;
  plano_trabalho?: string;
  lots?: ContractLot[];
  competencias?: Competencia[];
  meta_itens?: MetaModeloItem[];
  modelos?: MetaModelo[];
  metas_qualitativas?: MetaQualitativa[];
  indicadores?: IndicadorPlano[];
  termo_referencia?: TermoReferencia | null;
  aditivos?: TermoAditivo[];
  apostilamentos?: TermoApostilamento[];
}

export interface Competencia {
  id: string;
  nome: string;
  ano: number;
  mes: number;
  estado: CompetenciaEstado;
  contrato_id: string;
  contrato_titulo?: string;
  contrato_processo?: string;
  meta_versao_id: string;
  encerrada_em?: string | null;
  encerrada_por?: string | null;
  total_profissionais?: number;
  total_vinculos?: number;
}

export interface Unit {
  id: string;
  nome: string;
  cnes?: string | null;
  tipo_servico: string;
  situacao: 'ativo' | 'inativo';
  lote_id: string;
  /** Serviço do plano de trabalho (define as metas dos vínculos da unidade). */
  servico_plano?: string | null;
  lote_numero?: string;
  lote_area?: string;
}

export type TipoEquipe = 'ESF' | 'eAP' | 'eMulti' | 'Outra';

export interface Equipe {
  id: string;
  unit_id: string;
  unidade_nome?: string;
  lote_id?: string;
  nome: string;
  ine?: string | null;
  tipo: TipoEquipe;
  codigo_local?: string | null;
}

export interface Cargo {
  id: string;
  nome: string;
  cbo?: string | null;
  is_acs: number;
}

export interface Professional {
  id: string;
  nome_completo: string;
  situacao: 'ativo' | 'inativo';
  vinculos_count?: number;
  enquadramentos_count?: number;
}

export interface Enquadramento {
  id: string;
  professional_id: string;
  contract_id: string;
  termo_referencia_id?: string | null;
  aditivo_id?: string | null;
  apostilamento_id?: string | null;
  plano_trabalho_ref?: string | null;
  data_inicio?: string | null;
  data_fim?: string | null;
  observacao?: string | null;
  contrato_titulo?: string;
  tr_numero?: string | null;
  aditivo_numero?: string | null;
  aditivo_tipo?: string | null;
  apostilamento_numero?: string | null;
  apostilamento_tipo?: string | null;
}

export interface ProfissionalEnquadrado {
  id: string;
  professional_id: string;
  professional_nome: string;
  situacao: string;
  data_inicio?: string | null;
  data_fim?: string | null;
  plano_trabalho_ref?: string | null;
  tr_numero?: string | null;
  aditivo_numero?: string | null;
  apostilamento_numero?: string | null;
}

export type TipoCadastro = 'unidade' | 'equipe' | 'cargo' | 'profissional';

export interface ImpactoExclusao {
  nome: string;
  vinculos: number;
  metas: number;
  producoes: number;
  populacoes: number;
  enquadramentos: number;
  itens_plano: number;
  competencias_encerradas: { id: string; nome: string }[];
  bloqueado: boolean;
  motivo: string | null;
}

export interface Vinculo {
  id: string;
  competencia_id: string;
  competencia_nome: string;
  competencia_estado: string;
  professional_id: string;
  professional_nome: string;
  unit_id: string;
  unit_nome: string;
  cargo_id: string;
  cargo_nome: string;
  cargo_cbo?: string | null;
  cargo_is_acs: number;
  carga_horaria: number;
  acs_populacao?: number | null;
  team_id?: string | null;
  team_nome?: string | null;
}

export interface SemanaProjetada {
  numero: number;
  inicio: string; // ISO yyyy-mm-dd
  fim: string;
  meta: number;
  producao: number | null;
}

export interface AtividadeCalculada {
  id: string;
  competencia_id: string;
  vinculo_id?: string | null;
  meta_modelo_item_id: string | null;
  meta_avulsa_id?: string | null;
  descricao_atividade: string;
  periodicidade: 'semanal' | 'mensal';
  quantidade_referencia: number | null;
  meta_mensal: number;
  meta_mensal_ajustada_motivo?: string | null;
  is_total_resumo: number;
  ordem: number;
  // Origem da meta (plano de trabalho ou meta fora do contrato), enviada pelo quadro:
  origem_codigo?: string | null;
  origem_unidade?: string | null;
  origem_observacao?: string | null;
  origem_carga_horaria?: number | string | null;
  origem_pagina?: number | string | null;
  origem_documento?: string | null;
  origem_modelo?: string | null;
  origem_criada_em?: string | null;
  // Projeção por semana da competência (N semanas):
  semanas: SemanaProjetada[];
  producaoMensal: number;
  faltaCumprir: number;
  cumprimentoPercentual: number | null;
  excedente: number;
}

export interface ProfissionalQuadro {
  vinculo_id: string;
  professional_id: string;
  nome_completo: string;
  carga_horaria: number;
  team_id?: string | null;
  equipe_nome?: string | null;
  version: number;
  is_acs: boolean;
  acs_populacao: number | null; // null = não informado, 0 = 0
  atividades: AtividadeCalculada[];
}

export interface CargoQuadro {
  cargo_id: string;
  cargo_nome: string;
  cargo_cbo?: string | null;
  is_acs: boolean;
  profissionais: ProfissionalQuadro[];
}

export interface UnidadeQuadro extends Unit {
  cargos: CargoQuadro[];
}

export interface AuditLog {
  id: string;
  created_at: string;
  user_id: string;
  user_nome: string;
  user_perfil?: string | null;
  ip?: string | null;
  acao: string;
  entidade: string;
  entidade_id: string;
  valor_anterior?: string | null;
  valor_novo?: string | null;
  justificativa?: string | null;
}

export interface DashboardStats {
  profissionais_distintos: number;
  vinculos_ativos: number;
  metas_com_quota: number;
  metas_atingidas: number;
  metas_em_andamento: number;
  metas_sem_quota: number;
  taxa_atingimento: number;
  total_lancamentos_pendentes: number;
  total_produzido: number;
  total_falta_cumprir: number;
  atividades: {
    descricao_atividade: string;
    total_profissionais_com_atividade: number;
    meta_total_mensal: number;
  }[];
}

export type InconsistenciaSeveridade = 'critica' | 'alta' | 'media' | 'informativa';
export type InconsistenciaCategoria = 'vinculos' | 'equipes' | 'metas' | 'cargos' | 'contratos';

export interface Inconsistencia {
  id: string;
  categoria: InconsistenciaCategoria;
  severidade: InconsistenciaSeveridade;
  titulo: string;
  descricao: string;
  impacto_fluxo: string; // Explica exatamente como este problema atrapalha o fluxo do projeto
  entidade_tipo: 'vinculo' | 'meta' | 'cargo' | 'contrato' | 'profissional';
  entidade_id: string;
  entidade_nome: string;
  unidade_nome?: string;
  acao_sugerida: string;
  link_acao?: {
    tab: 'acompanhamento' | 'cadastros' | 'contratos' | 'import_export';
    subtab?: string;
    filtro?: string;
  };
}

export interface InconsistenciasResumo {
  total: number;
  criticas: number;
  altas: number;
  medias: number;
  informativas: number;
  por_categoria: {
    vinculos: number;
    equipes: number;
    metas: number;
    cargos: number;
    contratos: number;
  };
  itens: Inconsistencia[];
}

export interface VisaoCompetencia {
  id: string; nome: string; ano: number; mes: number; estado: string;
  profissionais: number; vinculos: number; metas: number; atingidas: number;
  meta_total: number; produzido: number; falta: number; pct: number; lancamentos_pendentes: number;
  por_unidade: { unidade: string; profissionais: number; meta_total: number; produzido: number; pct: number }[];
  por_atividade: { atividade: string; meta_total: number; produzido: number; pct: number }[];
}

export interface VisaoContrato {
  id: string; titulo: string; numero_processo: string; tipo?: string; entidade?: string;
  vigencia_inicio: string; vigencia_fim: string; status_vigencia?: string; valor_global?: number; valor_mensal?: number;
  aditivos: number; apostilamentos: number; enquadrados: number; unidades: number;
  competencias: VisaoCompetencia[];
}

// ---- Metas do cargo ----
export interface MetaPlanoDoCargo {
  id: string;
  codigo_atividade: string;
  descricao_atividade: string;
  servico: string | null;
  carga_horaria_ref: number | null;
  periodicidade: 'semanal' | 'mensal';
  quantidade_referencia: number | null;
  cargo_original: string | null;
  cargo_original_nome: string | null;
  ligado: number;
}
export interface MetaAvulsa {
  id?: string;
  codigo?: string | null;
  descricao: string;
  periodicidade: 'semanal' | 'mensal';
  quantidade_referencia: number | string | null;
}
export interface MetasDoCargo {
  modelo_id: string | null;
  modelos: { id: string; versao: string; descricao?: string | null }[];
  plano: MetaPlanoDoCargo[];
  avulsas: MetaAvulsa[];
}
export interface ImpactoMetasCargo {
  vinculos_considerados: number;
  vinculos_afetados: number;
  competencias: number;
  impacto: { descricao: string; ganham: number; perdem: number }[];
  aplicado: boolean;
}
export interface MetaPrevia {
  origem: 'plano' | 'avulsa';
  ref_id: string;
  codigo: string | null;
  descricao: string;
  periodicidade: string;
  quantidade_referencia: number | null;
  meta_mensal: number;
}

export interface PeriodoSemana { numero?: number; data_inicio: string; data_fim: string }
export interface PreviaNovaCompetencia {
  nome: string;
  origem: { id: string; nome: string } | null;
  versao_plano: string;
  regera_metas: boolean;
  profissionais: { profissional: string; unidade: string; cargo: string; carga_horaria: number; metas_ativas: number }[];
  semanas: PeriodoSemana[];
}
