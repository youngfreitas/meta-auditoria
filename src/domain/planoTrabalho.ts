/**
 * Regras puras do Plano de Trabalho: qual versão das metas vale em cada competência e
 * quais itens do modelo se aplicam a um vínculo (cargo + carga horária + serviço da unidade).
 */

/**
 * Início de vigência do 1º Aditivo do Contrato 69/2025 (10/07/2026).
 * A competência é mensal: Julho/2026 é a primeira com as metas do aditivo; Junho/2026 e anteriores
 * usam as metas do contrato original. Para mudar a regra (ex.: Agosto), altere esta constante
 * antes da carga inicial, ou a `vigencia_inicio` do modelo no banco.
 */
export const ADITIVO_01_INICIO = '2026-07-10';

/** Serviços do plano de trabalho (liga unidade → metas). */
export const SERVICOS_PLANO: { codigo: string; nome: string; lote_id: string }[] = [
  { codigo: 'APS', nome: 'Atenção Primária à Saúde (ESF/ESB)', lote_id: 'lote-1' },
  { codigo: 'EMULTI', nome: 'eMulti', lote_id: 'lote-1' },
  { codigo: 'CEO', nome: 'Centro de Especialidades Odontológicas (CEO)', lote_id: 'lote-2' },
  { codigo: 'CEM', nome: 'Centro de Especialidades Médicas (CEM)', lote_id: 'lote-2' },
  { codigo: 'ONCO', nome: 'Núcleo de Apoio em Oncologia', lote_id: 'lote-2' },
  { codigo: 'UNIR', nome: 'UNIR – Unidade de Reabilitação', lote_id: 'lote-2' },
  { codigo: 'CAPS_AD', nome: 'CAPS álcool e outras drogas (CAPS-AD)', lote_id: 'lote-2' },
  { codigo: 'NUCLEO_VIOLENCIA', nome: 'Núcleo de Violência', lote_id: 'lote-2' },
  { codigo: 'CAPS_IJ', nome: 'Ambulatório de Atenção Psicossocial Infantojuvenil (CAPS IJ)', lote_id: 'lote-2' },
  { codigo: 'CAPS_I', nome: 'Centro de Atenção Psicossocial (CAPS I)', lote_id: 'lote-2' },
  { codigo: 'EMAD', nome: 'Equipe Multiprofissional de Atenção Domiciliar (EMAD)', lote_id: 'lote-2' },
  { codigo: 'UPA_MARANDUBA', nome: 'UPA Maranduba', lote_id: 'lote-3' },
  { codigo: 'PA_IPIRANGUINHA', nome: 'PA Ipiranguinha', lote_id: 'lote-3' },
  { codigo: 'SENTINELA', nome: 'Unidade Sentinela', lote_id: 'lote-3' },
  { codigo: 'FARMACIA_24H', nome: 'Farmácia 24h', lote_id: 'lote-3' },
  { codigo: 'SAMU_OESTE', nome: 'Base do SAMU Oeste (USB 11)', lote_id: 'lote-3' },
  { codigo: 'SAMU_NORTE', nome: 'Base do SAMU Norte (USB 12)', lote_id: 'lote-3' },
  { codigo: 'SAMU_SUL', nome: 'Base do SAMU Sul (USB 9)', lote_id: 'lote-3' },
  { codigo: 'SAMU_CENTRO', nome: 'Base do SAMU Centro (USB 10)', lote_id: 'lote-3' },
  { codigo: 'SAMU_AVANCADA', nome: 'Base do SAMU Avançada', lote_id: 'lote-3' },
  { codigo: 'CCZ', nome: 'Centro de Controle de Zoonoses (CCZ)', lote_id: 'lote-4' },
  { codigo: 'CRA', nome: 'Centro de Referência Animal', lote_id: 'lote-4' },
  { codigo: 'CRA_CENTRAL', nome: 'Centro de Referência Animal (Central)', lote_id: 'lote-4' },
  { codigo: 'CRA_SUL', nome: 'Centro de Referência Animal (Sul)', lote_id: 'lote-4' },
  { codigo: 'UVZ', nome: 'Unidade de Vigilância de Zoonoses (UVZ)', lote_id: 'lote-4' },
];


export const nomeDoServico = (codigo?: string | null) =>
  SERVICOS_PLANO.find((s) => s.codigo === codigo)?.nome ?? codigo ?? 'Sem serviço definido';

export interface ModeloVigencia {
  id: string;
  /** AAAA-MM-DD. Vazio/nulo = vale desde sempre (plano original). */
  vigencia_inicio?: string | null;
}

const chaveMes = (ano: number, mes: number) => `${ano}-${String(mes).padStart(2, '0')}`;

/**
 * Escolhe o modelo de metas da competência: o de `vigencia_inicio` mais recente cujo mês seja
 * menor ou igual ao da competência. Nulo se nenhum modelo se aplica (ou não há modelos).
 */
export function modeloParaCompetencia<T extends ModeloVigencia>(ano: number, mes: number, modelos: T[]): T | null {
  const comp = chaveMes(ano, mes);
  let melhor: T | null = null;
  let melhorInicio = '';
  for (const m of modelos) {
    const inicio = (m.vigencia_inicio || '').slice(0, 7);
    if (inicio > comp) continue;
    if (melhor === null || inicio >= melhorInicio) {
      melhor = m;
      melhorInicio = inicio;
    }
  }
  return melhor;
}

export interface ItemSelecionavel {
  cargo_id: string | null;
  natureza: string;
  /** Código do serviço do plano; nulo = vale para qualquer serviço (meta cadastrada à mão). */
  servico: string | null;
  /** Carga horária semanal de referência; nulo = qualquer carga. */
  carga_horaria_ref: number | null;
}

/**
 * Serviços do plano aceitos para um vínculo: equipe eMulti → EMULTI; senão o `servico_plano` da unidade;
 * unidade do Lote 1 sem serviço informado é tratada como APS. Sem correspondência → lista vazia.
 */
export function servicosAceitos(
  unidadeServico: string | null | undefined,
  loteId: string | null | undefined,
  tipoEquipe?: string | null,
): string[] {
  if ((tipoEquipe || '').toLowerCase() === 'emulti') return ['EMULTI'];
  if (unidadeServico) return [unidadeServico];
  if (loteId === 'lote-1') return ['APS'];
  return [];
}

/** Itens individuais do modelo que se aplicam ao vínculo (cargo, serviço da unidade e carga horária). */
export function selecionarItensDoModelo<T extends ItemSelecionavel>(
  itens: T[],
  vinculo: { cargo_id: string; carga_horaria: number; servicos: string[] },
): T[] {
  return itens.filter((it) => {
    if (it.natureza === 'equipe' || it.cargo_id !== vinculo.cargo_id) return false;
    if (it.servico && !vinculo.servicos.includes(it.servico)) return false;
    if (it.carga_horaria_ref != null && it.carga_horaria_ref !== vinculo.carga_horaria) return false;
    return true;
  });
}

/** Rótulo do mês de uma data AAAA-MM-DD (ou vazio). */
export function formatarDataBR(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : null;
}
