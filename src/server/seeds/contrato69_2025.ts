/**
 * Dados reais do Contrato nº 69/2025 (Santa Casa de Misericórdia Irmandade Senhor dos Passos de Ubatuba),
 * transcritos da "Planilha Metas do plano de trabalho e aditivo.xlsx", que por sua vez transcreve:
 *  - Processo 10429.2025 – Contrato nº 69.2025 (sem aditivo), PDF p. 309–333;
 *  - Aditivo do 69.2025, PDF p. 167–202.
 *
 * Regras de fidelidade: valores como impressos (inclusive totais); nada é recalculado nem inventado.
 * Quando um quantitativo não existe no plano, `qtd` fica `null` (sem cota automática).
 * "X atendimentos + N grupos" vira dois itens (atendimentos e grupos).
 */
import { ADITIVO_01_INICIO } from '../../domain/planoTrabalho';
import {
  INDICADORES_ADITIVO,
  INDICADORES_ORIGINAL,
  QUALITATIVAS_ADITIVO,
  QUALITATIVAS_ORIGINAL,
} from './contrato69_2025_plano';

export const CONTRATO_ID = 'contrato-69-2025';
export const ADITIVO_ID = 'aditivo-01-contrato-69-2025';
export const MODELO_ORIGINAL_ID = 'pt-69-2025-original';
export const MODELO_ADITIVO_ID = 'pt-69-2025-aditivo-01';
export const MIGRACAO_ID = '003_contrato_69_2025_real';

export const FONTE_ORIGINAL = 'Processo 10429.2025 – Contrato nº 69.2025 (sem aditivo), PDF p. 309–333';
export const FONTE_ADITIVO = 'Aditivo do 69.2025, PDF p. 167–202';

export const CONTRATO_REAL = {
  titulo: 'Contrato nº 69/2025 — Santa Casa de Misericórdia Irmandade Senhor dos Passos de Ubatuba',
  numero_processo: 'Processo 10429/2025',
  entidade: 'Santa Casa de Misericórdia Irmandade Senhor dos Passos de Ubatuba',
  cnpj: '72.747.967/0001-42',
  cnes_entidade: '2702193',
  documento_referencia: `${FONTE_ORIGINAL}; ${FONTE_ADITIVO}`,
  plano_trabalho:
    'Plano de Trabalho com indicadores e metas de medição para pagamento em 4 lotes: I – Atenção Primária à Saúde ' +
    '(metas semanais por cargo, eMulti e novos indicadores de financiamento da APS C/M/B); II – Atenção Especializada ' +
    '(CEO, CEM, Núcleo de Apoio em Oncologia, UNIR, CAPS-AD, Núcleo de Violência, CAPS IJ, CAPS I e EMAD); ' +
    'III – Rede de Urgência e Emergência; IV – Proteção e Bem-Estar Animal. ' +
    `Fontes: ${FONTE_ORIGINAL} (metas originais) e ${FONTE_ADITIVO} (metas do 1º aditivo, vigentes a partir de 10/07/2026).`,
  campos_pendentes: ['valor_global', 'valor_mensal', 'vigencia_inicio', 'vigencia_fim', 'gestor_responsavel'],
};

export const ADITIVO_REAL = {
  id: ADITIVO_ID,
  numero: 'Termo Aditivo nº (a confirmar)',
  tipo: 'alteracao_qualitativa',
  data_assinatura: '',
  vigencia_inicio: ADITIVO_01_INICIO,
  objeto_justificativa: 'Alteração do Plano de Trabalho — metas 2026/2027 (Aditivo do 69.2025, p. 167–202)',
};

export const LOTES = [
  { id: 'lote-1', numero: 'I', area: 'Atenção Primária à Saúde' },
  { id: 'lote-2', numero: 'II', area: 'Atenção Especializada' },
  { id: 'lote-3', numero: 'III', area: 'Rede de Urgência e Emergência' },
  { id: 'lote-4', numero: 'IV', area: 'Proteção e Bem-Estar Animal' },
];

/**
 * Cargos do plano. Os ids existentes (ACS, médico, enfermeiro, dentista, técnico) são reaproveitados.
 * CBO: código da CBO-2002 conforme conhecimento do transcritor; `null` quando houver dúvida
 * (conferir na tabela oficial antes de usar em exportações para o e-SUS).
 */
export const CARGOS = {
  ACS: { id: 'cargo-acs', nome: 'Agente Comunitário de Saúde', cbo: '515105' },
  MEDICO: { id: 'cargo-medico-esf', nome: 'Médico da ESF', cbo: '225142' },
  ENFERMEIRO_ESF: { id: 'cargo-enfermeiro-esf', nome: 'Enfermeiro da ESF', cbo: '223565' },
  DENTISTA: { id: 'cargo-dentista-esb', nome: 'Cirurgião Dentista da ESB', cbo: '223208' },
  TEC_ENF: { id: 'cargo-tec-enf', nome: 'Técnico de Enfermagem', cbo: '322205' },
  ASB: { id: 'cargo-asb', nome: 'Auxiliar em Saúde Bucal', cbo: '322430' },
  ENFERMEIRO: { id: 'cargo-enfermeiro', nome: 'Enfermeiro', cbo: '223505' },
  MEDICO_CLINICO: { id: 'cargo-medico-clinico', nome: 'Médico Clínico Geral', cbo: '225125' },
  PSIQUIATRA: { id: 'cargo-med-psiquiatra', nome: 'Médico Psiquiatra', cbo: '225133' },
  DERMATO: { id: 'cargo-med-dermatologista', nome: 'Médico Dermatologista', cbo: '225135' },
  CARDIO: { id: 'cargo-med-cardiologista', nome: 'Médico Cardiologista', cbo: '225120' },
  GINECO: { id: 'cargo-med-ginecologista', nome: 'Médico Ginecologista/Obstetra', cbo: '225250' },
  NEFRO: { id: 'cargo-med-nefrologista', nome: 'Médico Nefrologista', cbo: '225235' },
  OTORRINO: { id: 'cargo-med-otorrino', nome: 'Médico Otorrinolaringologista', cbo: '225275' },
  PEDIATRA: { id: 'cargo-med-pediatra', nome: 'Médico Pediatra', cbo: '225124' },
  ENDOCRINO: { id: 'cargo-med-endocrinologista', nome: 'Médico Endocrinologista', cbo: '225155' },
  ORTOPEDISTA: { id: 'cargo-med-ortopedista', nome: 'Médico Ortopedista', cbo: '225270' },
  OFTALMO: { id: 'cargo-med-oftalmologista', nome: 'Médico Oftalmologista', cbo: '225265' },
  NEUROLOGISTA: { id: 'cargo-med-neurologista', nome: 'Médico Neurologista Adulto', cbo: '225112' },
  NEURO_PED: { id: 'cargo-med-neuro-pediatrico', nome: 'Médico Neurologista Pediátrico', cbo: null },
  HEMATO: { id: 'cargo-med-hematologista', nome: 'Médico Hematologista', cbo: '225180' },
  PROCTO: { id: 'cargo-med-proctologista', nome: 'Médico Proctologista', cbo: '225280' },
  FISIO: { id: 'cargo-fisioterapeuta', nome: 'Fisioterapeuta', cbo: '223605' },
  NUTRI: { id: 'cargo-nutricionista', nome: 'Nutricionista', cbo: '223710' },
  PSICOLOGO: { id: 'cargo-psicologo', nome: 'Psicólogo', cbo: '251510' },
  AS: { id: 'cargo-assistente-social', nome: 'Assistente Social', cbo: '251605' },
  FONO: { id: 'cargo-fonoaudiologo', nome: 'Fonoaudiólogo', cbo: '223810' },
  TO: { id: 'cargo-terapeuta-ocupacional', nome: 'Terapeuta Ocupacional', cbo: '223905' },
  OFICINEIRO: { id: 'cargo-oficineiro', nome: 'Oficineiro', cbo: null },
  VET_CLINICO: { id: 'cargo-vet-clinico', nome: 'Médico Veterinário Clínico Geral', cbo: '223305' },
  VET_CIRURGIAO: { id: 'cargo-vet-cirurgiao', nome: 'Médico Veterinário Cirurgião', cbo: '223305' },
  TRATADOR: { id: 'cargo-tratador-animais', nome: 'Tratador de Animais', cbo: null },
} as const;
export type CargoKey = keyof typeof CARGOS;

export interface ItemSeed {
  id: string;
  codigo: string;
  lote_id: string;
  servico: string;
  cargo_key: CargoKey | null;
  carga_horaria_ref: number | null;
  tipo_equipe: string | null;
  natureza: 'individual' | 'equipe' | 'servico';
  descricao: string;
  periodicidade: 'semanal' | 'mensal';
  quantidade_referencia: number | null;
  unidade_medida: string | null;
  observacao: string | null;
  fonte_pagina: string;
  is_total_resumo: 0 | 1;
  ordem: number;
}

type Per = 'semanal' | 'mensal';
interface Extra { obs?: string | null; h?: string; resumo?: boolean; ch?: number | null; cargo?: CargoKey; natureza?: ItemSeed['natureza']; tipo_equipe?: string }
type Row = [desc: string, per: Per, qtd: number | null, un?: string | null, extra?: Extra];
interface Base { lote: string; servico: string; pag: string; cargo?: CargoKey; ch?: number | null; natureza?: ItemSeed['natureza']; tipo_equipe?: string }

const pg = (pdf: string, plano: string) => `p. ${pdf} do PDF (p. ${plano} do plano)`;

class Builder {
  itens: ItemSeed[] = [];
  private n = 0;
  private cod = new Map<string, number>();
  constructor(private prefix: string) {}
  add(base: Base, rows: Row[]) {
    for (const [desc, per, qtd, un, ex = {}] of rows) {
      const cargo = ex.cargo ?? base.cargo ?? null;
      const ch = ex.ch !== undefined ? ex.ch : base.ch ?? null;
      const natureza = ex.natureza ?? base.natureza ?? (cargo ? 'individual' : 'servico');
      const prefix = `${base.servico}-${cargo ?? 'SERV'}${ch ? `-${ch}H` : ''}`;
      const seq = (this.cod.get(prefix) ?? 0) + 1;
      this.cod.set(prefix, seq);
      this.n += 1;
      const obsPartes = [ex.obs, ex.h ? `Distribuição horária semanal: ${ex.h}` : null].filter(Boolean);
      this.itens.push({
        id: `${this.prefix}-${String(this.n).padStart(4, '0')}`,
        codigo: `${prefix}-${String(seq).padStart(2, '0')}`,
        lote_id: base.lote,
        servico: base.servico,
        cargo_key: cargo,
        carga_horaria_ref: ch,
        tipo_equipe: ex.tipo_equipe ?? base.tipo_equipe ?? null,
        natureza,
        descricao: desc,
        periodicidade: per,
        quantidade_referencia: qtd,
        unidade_medida: un ?? null,
        observacao: obsPartes.length ? obsPartes.join(' | ') : null,
        fonte_pagina: base.pag,
        is_total_resumo: ex.resumo ? 1 : 0,
        ordem: this.n,
      });
    }
    return this;
  }
}

const ACS_SEGUIMENTOS =
  '40 visitas semanais, sendo obrigatórios os seguintes seguimentos: ' +
  '02 visitas domiciliares realizadas para todas as crianças menores de 6 meses de vida, sendo a primeira até os primeiros 30 dias de vida e a segunda até os 6 meses de vida. ' +
  '03 visitas domiciliares após a primeira consulta de pré-natal, para todas as gestantes. ' +
  '01 visita domiciliar realizada durante o puerpério. ' +
  '02 visitas domiciliares com intervalo mínimo de 30 dias, realizadas nos últimos 12 meses para todos os pacientes diabéticos. ' +
  '02 visitas domiciliares, com intervalo mínimo de 30 dias, realizadas nos últimos 12 meses para todos os pacientes hipertensos. ' +
  '02 visitas domiciliares, com intervalo mínimo de 30 (trinta) dias entre as visitas, nos últimos 12 meses para todos os pacientes idosos. ' +
  '* De acordo com a demanda da microárea.';

const EMULTI_TXT =
  'Apoio às equipes de Estratégia Saúde da Família; apoio matricial; atendimento compartilhado; e atendimento individual; ' +
  'discussões de casos; reunião de equipe; projeto terapêutico; ações intersetoriais, grupos e ações de prevenção e promoção da saúde.';

const AT = 'atendimentos';
const GR = 'grupos';

// ============================================================================
// PLANO ORIGINAL (Processo 10429.2025 – sem aditivo)
// ============================================================================
const o = new Builder('pt69o');
const L1 = 'lote-1', L2 = 'lote-2', L3 = 'lote-3', L4 = 'lote-4';

o.add({ lote: L1, servico: 'APS', cargo: 'MEDICO', ch: 40, pag: pg('309', '36') }, [
  ['Consultas agendadas', 'semanal', 76, AT, { h: '24 h' }],
  ['Consulta demanda espontânea', 'semanal', 32, AT, { h: '8 h' }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Visita domiciliar', 'semanal', 4, 'visitas', { h: '4 h' }],
  ['Total de atendimentos e atividades/semana', 'semanal', 114, null, { resumo: true, obs: 'Total de 114 atend. e ativid/semana (Total de 40h/semana)' }],
]);
o.add({ lote: L1, servico: 'APS', cargo: 'ENFERMEIRO_ESF', ch: 40, pag: pg('309–310', '36–37') }, [
  ['Consultas agendadas', 'semanal', 48, AT, { h: '16 h', obs: 'Consulta de Enfermagem' }],
  ['Consulta demanda espontânea', 'semanal', 20, AT, { h: '4 h', obs: 'Consulta de Enfermagem a demandas espontâneas' }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Procedimento de enfermagem', 'semanal', 20, 'procedimentos', { h: '8 h', obs: 'Coleta de citopatológico, avaliação de curativo, procedimentos privativos do enfermeiro' }],
  ['Visita domiciliar', 'semanal', 4, 'visitas', { h: '4 h' }],
  ['Administrativo', 'semanal', null, null, { h: '4 h', obs: 'Fechamentos, reunião com enfermeiro gerente e atendimento à demanda característica da unidade' }],
  ['Total de atendimentos e atividades/semana', 'semanal', 94, null, { resumo: true, obs: 'Total de 94 atend. e ativid/semana + adm (Total de 40h/semana)' }],
]);
o.add({ lote: L1, servico: 'APS', cargo: 'TEC_ENF', ch: 40, pag: pg('310', '37') }, [
  ['Atribuição da função', 'semanal', null, null, { h: '32 h', obs: 'Procedimentos da função: curativo, vacinação, medidas antropométricas, inalações, aferição de PA e dextro, entre outros procedimentos, agendamento de visita' }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Visita domiciliar', 'semanal', 4, 'visitas agendadas', { h: '4 h' }],
]);
o.add({ lote: L1, servico: 'APS', cargo: 'ACS', ch: 40, pag: pg('311–312', '38–39') }, [
  ['Visita domiciliar', 'semanal', 40, 'visitas', { h: '32 h', obs: ACS_SEGUIMENTOS }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Demanda característica da unidade', 'semanal', null, null, { h: '4 h', obs: 'Apoio se necessário em adm. na vacinação, recepção, busca ativa em área de abrangência, entre outros.' }],
]);
const ODONTO_TXT = 'Mínimo de 48 agendados e 16 urgências, com no mínimo 256 procedimentos';
o.add({ lote: L1, servico: 'APS', cargo: 'DENTISTA', ch: 40, pag: pg('312', '39') }, [
  ['Consultas agendadas', 'semanal', 48, AT, { h: '32 h (agendada e urgência)', obs: ODONTO_TXT }],
  ['Consultas de urgência', 'semanal', 16, AT, { obs: ODONTO_TXT }],
  ['Procedimentos', 'semanal', 256, 'procedimentos', { obs: ODONTO_TXT }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Visita domiciliar', 'semanal', 4, 'visitas', { h: '4 h' }],
  ['Total de atendimentos e atividades/semana', 'semanal', 100, null, { resumo: true, obs: 'Total de 100 atend. e ativid/semana (Total de 40h/semana)' }],
]);
o.add({ lote: L1, servico: 'APS', cargo: 'ASB', ch: 40, pag: pg('312–313', '39–40') }, [
  ['Auxílio em consultas agendadas', 'semanal', 48, AT, { h: '32 h (agendada e urgência)', obs: ODONTO_TXT }],
  ['Auxílio em consultas de urgência', 'semanal', 16, AT, { obs: ODONTO_TXT }],
  ['Procedimentos', 'semanal', 256, 'procedimentos', { obs: ODONTO_TXT }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Visita domiciliar', 'semanal', 4, 'visitas', { h: '4 h' }],
  ['Total de atendimentos e atividades/semana', 'semanal', 100, null, { resumo: true, obs: 'Total de 100 atend. e ativid/semana (Total de 40h/semana)' }],
]);
{
  const pag = pg('313', '40');
  const base = { lote: L1, servico: 'EMULTI', pag };
  const emulti: [CargoKey, number][] = [['FISIO', 30], ['NUTRI', 40], ['PSICOLOGO', 40], ['AS', 30], ['FONO', 30]];
  for (const [cargo, ch] of emulti) {
    o.add({ ...base, cargo, ch }, [['Atuação eMulti', 'mensal', null, null, { h: `${ch} h`, obs: EMULTI_TXT }]]);
  }
  o.add({ ...base, natureza: 'equipe', tipo_equipe: 'eMulti' }, [
    ['Reunião por equipe', 'mensal', 1, 'reunião', { obs: '01 reunião por equipe mensal.' }],
  ]);
}

// Lote 2 – Atenção Especializada (metas mensais)
const REALIZAR = (n: number, extra = '') => `Realizar no mínimo ${n} atendimentos por profissional/mês${extra}`;
/** Linha profissional: "N atendimentos [+ G grupos]" → 1 ou 2 itens. */
function prof(cargo: CargoKey, ch: number | null, at: number, grupos?: number, obs?: string): Row[] {
  const texto = obs ?? REALIZAR(at, grupos ? ` + ${grupos} grupos` : '');
  const r: Row[] = [['Atendimentos', 'mensal', at, AT, { cargo, ch, obs: texto }]];
  if (grupos) r.push(['Grupos', 'mensal', grupos, GR, { cargo, ch, obs: texto }]);
  return r;
}

o.add({ lote: L2, servico: 'CEO', pag: pg('323–324', '50–51') }, [
  ['Atendimento para Pacientes Especiais', 'mensal', 80, 'procedimentos', { obs: '80 procedimentos sendo 15% restauração' }],
  ['Atendimento de Endodontia', 'mensal', 35, 'canais tratados', { obs: '35 canais tratados sendo 20% molares' }],
  ['Atendimento de Periodontia', 'mensal', 60, 'procedimentos', { obs: '60 procedimentos mês' }],
  ['Atendimento de Bucomaxilo', 'mensal', 60, 'extrações', { obs: '60 extrações mês' }],
  ['Produção de Prótese Dentária', 'mensal', 40, null],
]);
const CEM_ORIG: [CargoKey, number, number][] = [
  ['DERMATO', 20, 160], ['CARDIO', 20, 160], ['GINECO', 20, 200], ['NEFRO', 8, 64], ['OTORRINO', 8, 45], ['PEDIATRA', 20, 200], ['ENDOCRINO', 20, 250], ['ORTOPEDISTA', 20, 200],
];
for (const [c, ch, n] of CEM_ORIG) {
  o.add({ lote: L2, servico: 'CEM', pag: pg('324', '51') }, prof(c, ch, n, undefined, `${CARGOS[c].nome}/${ch} horas — Realizar no mínimo ${n} atendimentos por profissional/mês`));
}
o.add({ lote: L2, servico: 'CEM', pag: pg('324', '51') }, [
  ['Consultas Especialidades/Exames (a contratar)*', 'mensal', 7721, 'atendimentos/exames', {
    obs: 'Realizar 7.721 atendimentos/exames por mês. * Os profissionais especialistas que, porventura, não puderem ser contratados por hora devido à falta de profissional qualificado disponível nesta modalidade poderão ser convertidos em atendimentos/consultas, bem como os exames das especialidades a serem contratados por padrão de contagem de procedimentos.',
  }],
]);
for (const [c, n] of [['ENFERMEIRO', 100], ['PSICOLOGO', 150], ['AS', 150], ['NUTRI', 100], ['FISIO', 150]] as [CargoKey, number][]) {
  o.add({ lote: L2, servico: 'ONCO', pag: pg('325', '52') }, prof(c, null, n));
}
for (const [c, ch, n] of [['FONO', 30, 180], ['TO', 30, 225], ['FISIO', 30, 240]] as [CargoKey, number, number][]) {
  o.add({ lote: L2, servico: 'UNIR', pag: pg('325', '52') }, prof(c, ch, n));
}
{
  const b = { lote: L2, servico: 'CAPS_AD', pag: pg('325–326', '52–53') };
  o.add(b, prof('MEDICO_CLINICO', 10, 70));
  o.add(b, prof('TO', 30, 150, 8));
  o.add(b, prof('PSIQUIATRA', 40, 200));
  o.add(b, prof('PSIQUIATRA', 20, 100));
  o.add(b, prof('ENFERMEIRO', null, 100, 4));
  o.add(b, prof('PSICOLOGO', 40, 160, 8));
  o.add(b, prof('PSICOLOGO', 20, 80, 4));
  o.add(b, prof('AS', null, 150, 4));
  o.add(b, [['Oficinas', 'mensal', 20, 'oficinas', { cargo: 'OFICINEIRO', obs: 'Realizar no mínimo 20 oficinas por mês' }]]);
}
{
  const b = { lote: L2, servico: 'NUCLEO_VIOLENCIA', pag: pg('326', '53') };
  o.add(b, prof('PSIQUIATRA', 20, 100));
  o.add(b, prof('ENFERMEIRO', null, 100, 4));
  o.add(b, prof('PSICOLOGO', 20, 80, 4));
  o.add(b, prof('AS', null, 150, 4));
}
{
  const b = { lote: L2, servico: 'CAPS_IJ', pag: pg('327', '54') };
  o.add(b, prof('TO', null, 150, 8));
  o.add(b, prof('PSIQUIATRA', 20, 100));
  o.add(b, prof('PSIQUIATRA', 40, 200));
  o.add(b, prof('ENFERMEIRO', null, 100, 4));
  o.add(b, prof('PSICOLOGO', 40, 160, 8));
  o.add(b, prof('PSICOLOGO', 20, 80, 4));
  o.add(b, prof('FONO', 30, 100));
  o.add(b, prof('AS', null, 150, 4));
  o.add(b, [['Oficinas', 'mensal', 20, 'oficinas', { cargo: 'OFICINEIRO', obs: 'Realizar no mínimo 20 oficinas por mês' }]]);
}
{
  const b = { lote: L2, servico: 'CAPS_I', pag: pg('327–328', '54–55') };
  o.add(b, prof('TO', 30, 150, 8));
  o.add(b, prof('PSIQUIATRA', 20, 100));
  o.add(b, prof('PSIQUIATRA', 40, 200));
  o.add(b, prof('ENFERMEIRO', null, 100, 4));
  o.add(b, prof('PSICOLOGO', 40, 160, 8));
  o.add(b, prof('PSICOLOGO', 20, 80, 4));
  o.add(b, prof('AS', null, 150, 4));
  o.add(b, [['Oficinas', 'mensal', 20, 'oficinas', { cargo: 'OFICINEIRO', obs: 'Realizar no mínimo 20 oficinas por mês' }]]);
}
for (const [c, n] of [['ENFERMEIRO', 40], ['MEDICO_CLINICO', 40], ['PSICOLOGO', 40], ['AS', 40], ['NUTRI', 40]] as [CargoKey, number][]) {
  o.add({ lote: L2, servico: 'EMAD', pag: pg('328', '55') }, prof(c, null, n));
}

// Lote 4 – Proteção e Bem-Estar Animal (original)
o.add({ lote: L4, servico: 'CCZ', pag: pg('332', '59') }, [
  ['Manejo de animais', 'mensal', 100, '%', { obs: '100% dos animais da unidade, higienizados e alimentados diariamente.' }],
  ['Cuidado com saúde dos animais', 'mensal', 100, '%', { obs: 'Atender integralmente 100% das prescrições da médica veterinária da unidade' }],
  ['Cuidado com saúde dos animais (observação)', 'mensal', 30, 'animais', { obs: 'Manter no mínimo 30 animais, entre cães e gatos, sob sua responsabilidade' }],
  ['Manejo da unidade', 'mensal', 100, '%', { obs: 'Organizar diariamente 100% das dependências do CCZ' }],
]);
o.add({ lote: L4, servico: 'CRA', pag: pg('332–333', '59–60') }, [
  ['Assistência médica veterinária', 'semanal', 20, 'horas', { obs: 'Realizar, no mínimo, 20 horas por semana de atendimento clínico geral com médico veterinário no serviço.' }],
  ['Programa de Esterilização Animal móvel', 'mensal', 130, 'castrações', { obs: 'Realizar, no mínimo, 130 castrações por mês no serviço' }],
]);

export const ITENS_ORIGINAL: ItemSeed[] = o.itens;

// ============================================================================
// ADITIVO Nº 01 (Aditivo do 69.2025) – vale a partir de ADITIVO_01_INICIO
// ============================================================================
const a = new Builder('pt69a');
const PROTEGIDO = '36 hrs + 4 hrs de horário protegido*';

a.add({ lote: L1, servico: 'APS', cargo: 'MEDICO', ch: 40, pag: pg('167', '38') }, [
  ['Consultas agendadas', 'semanal', 64, AT, { h: '21 h' }],
  ['Consulta demanda espontânea', 'semanal', 16, AT, { h: '7 h' }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Visita domiciliar', 'semanal', 4, 'visitas domiciliares', { h: '4 h' }],
  ['Total de atendimentos e atividades/semana', 'semanal', 86, null, { resumo: true, obs: `86 atendimentos e atividades (${PROTEGIDO})` }],
]);
a.add({ lote: L1, servico: 'APS', cargo: 'ENFERMEIRO_ESF', ch: 40, pag: pg('168', '39') }, [
  ['Consultas agendadas', 'semanal', 39, AT, { h: '13 h', obs: 'Consulta de enfermagem' }],
  ['Consulta demanda espontânea', 'semanal', 16, AT, { h: '5 h', obs: 'Consulta de enfermagem a demandas espontâneas' }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Procedimento de enfermagem', 'semanal', 20, 'procedimentos', { h: '6 h', obs: 'Coleta de citopatológico, avaliação de curativo, procedimentos privativos do enfermeiro' }],
  ['Visita domiciliar', 'semanal', 4, 'visitas', { h: '4 h' }],
  ['Administrativo', 'semanal', null, null, { h: '4 h', obs: 'Fechamentos, reunião com enfermeiro gerente e atendimento à demanda característica da unidade' }],
  ['Total de atendimentos e atividades/semana', 'semanal', 81, null, { resumo: true, obs: `81 atendimentos e atividades semanais + adm (${PROTEGIDO})` }],
]);
a.add({ lote: L1, servico: 'APS', cargo: 'TEC_ENF', ch: 40, pag: pg('168', '39') }, [
  ['Atribuição da função', 'semanal', null, null, { h: '30 h', obs: 'Procedimento da função: curativo, vacinação, medidas antropométricas, inalações, aferição de PA e Glicemia Capilar, entre outros procedimentos, agendamento de visita.' }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Visita domiciliar', 'semanal', 2, 'visitas agendadas', { h: '2 h', obs: `Total do quadro: "4 + atividades da função" (${PROTEGIDO})` }],
]);
a.add({ lote: L1, servico: 'APS', cargo: 'ACS', ch: 40, pag: pg('169–170', '40–41') }, [
  ['Visita domiciliar', 'semanal', 40, 'visitas', { h: '28 h', obs: ACS_SEGUIMENTOS }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião de equipe', { h: '2 h' }],
  ['Demanda característica da unidade', 'semanal', null, null, { h: '4 h', obs: `Apoio se necessário em demandas administrativas da unidade, na vacinação, recepção, busca ativa em área de abrangência, entre outros. Total do quadro: "42 + demandas da unidade" (${PROTEGIDO})` }],
]);
const ODONTO_ADT = 'Mínimo de 26 consultas agendadas e 30 consultas de urgência, com no mínimo 120 procedimentos realizados';
a.add({ lote: L1, servico: 'APS', cargo: 'DENTISTA', ch: 40, pag: pg('170', '41') }, [
  ['Consultas agendadas', 'semanal', 26, AT, { h: '31 h (agendada e urgência)', obs: ODONTO_ADT }],
  ['Consultas de urgência', 'semanal', 30, AT, { obs: ODONTO_ADT }],
  ['Procedimentos', 'semanal', 120, 'procedimentos', { obs: ODONTO_ADT }],
  ['Grupo educativo', 'semanal', 1, 'grupo', { h: '2 h' }],
  ['Reunião de equipe', 'semanal', 1, 'reunião', { h: '2 h' }],
  ['Visita domiciliar', 'semanal', 1, 'visita', { h: '1 h' }],
  ['Total de atendimentos e atividades/semana', 'semanal', 179, null, { resumo: true, obs: `Mínimo de 179 entre atendimentos e outras atividades (${PROTEGIDO})` }],
]);
// ASB: o aditivo não traz quadro próprio para Auxiliar de Cirurgião Dentista → nenhum item (ver descrição do modelo).
{
  const base = { lote: L1, servico: 'EMULTI', pag: pg('171', '42') };
  const emulti: [CargoKey, number, string][] = [
    ['FISIO', 30, '26 horas + 4 horas de horário protegido'],
    ['NUTRI', 40, '36 horas + 4 horas de horário protegido'],
    ['PSICOLOGO', 40, '36 horas + 4 horas de horário protegido'],
    ['AS', 30, '26 horas + 4 horas de horário protegido'],
    ['FONO', 30, '26 horas + 4 horas de horário protegido'],
  ];
  for (const [cargo, ch, h] of emulti) {
    a.add({ ...base, cargo, ch }, [['Atuação eMulti', 'mensal', null, null, { h, obs: EMULTI_TXT }]]);
  }
  a.add({ ...base, natureza: 'equipe', tipo_equipe: 'eMulti' }, [
    ['Reunião por equipe', 'mensal', 1, 'reunião', { obs: '01 reunião por equipe mensal.' }],
    ['Total de horas do quadro eMulti', 'semanal', 150, 'horas', { natureza: 'servico', resumo: true, obs: 'TOTAL: 150 horas' }],
  ]);
}

// Lote 2
a.add({ lote: L2, servico: 'CEO', pag: pg('183', '54') }, [
  ['Atendimento para Pacientes Especiais', 'mensal', 100, 'procedimentos', { obs: '100 procedimentos, sendo 20% restaurações' }],
  ['Atendimento de Endodontia', 'mensal', 35, 'canais tratados', { obs: '35 canais tratados, sendo 20% em molares (7 canais em molares)' }],
  ['Atendimento de Periodontia', 'mensal', 60, 'procedimentos', { obs: '60 procedimentos, sendo 20% cirúrgicos (12 procedimentos cirúrgicos)' }],
  ['Atendimento de Bucomaxilo', 'mensal', 150, 'procedimentos', { obs: '150 procedimentos, sendo 20% de dentes inclusos/impactados (30 procedimentos)' }],
  ['Atendimento Odontopediátrico', 'mensal', 100, 'procedimentos', { obs: '100 procedimentos, sendo 10% de tratamentos endodônticos em dentes decíduos (10 procedimentos)' }],
  ['Produção de Prótese Dentária', 'mensal', 40, 'próteses solicitadas', { obs: '40 próteses solicitadas' }],
  ['Total do CEO', 'mensal', 485, null, { resumo: true, obs: 'TOTAL: 485' }],
]);
const CEM_ADT: [CargoKey, number, number][] = [
  ['DERMATO', 20, 180], ['CARDIO', 20, 180], ['GINECO', 20, 200], ['NEFRO', 8, 50], ['OTORRINO', 8, 50], ['PEDIATRA', 20, 120], ['ENDOCRINO', 20, 200], ['ORTOPEDISTA', 20, 220],
  ['OFTALMO', 20, 180], ['NEUROLOGISTA', 20, 140], ['NEURO_PED', 8, 32], ['HEMATO', 8, 40], ['PROCTO', 8, 50],
];
const NOMES_CEM: Partial<Record<CargoKey, string>> = {
  GINECO: 'Médico Ginecologista/Obstetra (incluindo Alto Risco)',
  ENDOCRINO: 'Médico Endocrinologista (incluindo Hormonização)',
};
for (const [c, ch, n] of CEM_ADT) {
  a.add({ lote: L2, servico: 'CEM', pag: pg('183–184', '54–55') }, prof(c, ch, n, undefined, `${NOMES_CEM[c] ?? CARGOS[c].nome}/${ch} horas — Realizar no mínimo ${n} atendimentos por profissional/mês`));
}
a.add({ lote: L2, servico: 'CEM', pag: pg('183–184', '54–55') }, [
  ['Atendimentos (Enfermeiro)', 'mensal', 420, AT, { cargo: 'ENFERMEIRO', obs: 'Realizar no mínimo 420 atendimentos e 150 procedimentos por profissional/mês' }],
  ['Procedimentos (Enfermeiro)', 'mensal', 150, 'procedimentos', { cargo: 'ENFERMEIRO', obs: 'Realizar no mínimo 420 atendimentos e 150 procedimentos por profissional/mês' }],
  ['Produção Global da Atenção Especializada', 'mensal', 7721, 'procedimentos', { obs: '7.721 procedimentos/mês' }],
  ['Observação sobre profissionais não contratáveis por hora', 'mensal', null, null, {
    obs: 'Os profissionais especialistas que, porventura, não puderem ser contratados por hora devido à falta de profissional qualificado disponível nesta modalidade poderão ser convertidos em atendimentos/consultas, bem como os exames das especialidades a serem contratados por padrão de contagem de procedimentos.',
  }],
]);
for (const [c, n] of [['ENFERMEIRO', 80], ['PSICOLOGO', 120], ['AS', 120], ['NUTRI', 80], ['FISIO', 80]] as [CargoKey, number][]) {
  a.add({ lote: L2, servico: 'ONCO', pag: pg('185', '56') }, prof(c, null, n));
}
a.add({ lote: L2, servico: 'ONCO', pag: pg('185', '56') }, [['Total do Núcleo de Apoio em Oncologia', 'mensal', 480, AT, { resumo: true, obs: 'TOTAL: 480 atendimentos' }]]);
for (const [c, ch, n] of [['FISIO', 30, 170], ['TO', 30, 170], ['FONO', 30, 160], ['PSICOLOGO', 40, 190]] as [CargoKey, number, number][]) {
  a.add({ lote: L2, servico: 'UNIR', pag: pg('185', '56') }, prof(c, ch, n));
}
a.add({ lote: L2, servico: 'UNIR', pag: pg('185', '56') }, [['Total da UNIR', 'mensal', 690, AT, { resumo: true, obs: 'TOTAL: 690 atendimentos' }]]);
{
  const b = { lote: L2, servico: 'CAPS_AD', pag: pg('186', '57') };
  a.add(b, prof('MEDICO_CLINICO', 10, 55));
  a.add(b, prof('TO', 30, 60, 6));
  a.add(b, prof('PSIQUIATRA', 40, 170));
  a.add(b, prof('PSIQUIATRA', 20, 80));
  a.add(b, prof('ENFERMEIRO', 40, 100, 4));
  a.add(b, prof('PSICOLOGO', 40, 90, 8));
  a.add(b, prof('PSICOLOGO', 20, 45, 4));
  a.add(b, prof('AS', 30, 80, 2));
  a.add(b, [['Oficinas', 'mensal', 20, 'oficinas', { cargo: 'OFICINEIRO', obs: 'Realizar no mínimo 20 oficinas por mês' }]]);
  a.add(b, [['Total do CAPS-AD', 'mensal', 724, AT, { resumo: true, obs: 'TOTAL: 724 atendimentos + grupos' }]]);
}
{
  const b = { lote: L2, servico: 'NUCLEO_VIOLENCIA', pag: pg('187', '58') };
  a.add(b, prof('PSIQUIATRA', 20, 80));
  a.add(b, prof('ENFERMEIRO', 40, 100, 4));
  a.add(b, prof('PSICOLOGO', 40, 80, 4));
  a.add(b, prof('AS', 30, 120, 4));
  a.add(b, [['Total do Núcleo de Violência', 'mensal', 392, AT, { resumo: true, obs: 'TOTAL: 392 atendimentos + grupos' }]]);
}
{
  const b = { lote: L2, servico: 'CAPS_IJ', pag: pg('188', '59') };
  a.add(b, prof('PSIQUIATRA', 40, 120));
  a.add(b, prof('PSIQUIATRA', 20, 60));
  a.add(b, prof('PSICOLOGO', 40, 80, 6));
  a.add(b, prof('PSICOLOGO', 20, 40, 3));
  a.add(b, prof('ENFERMEIRO', null, 100, 4));
  a.add(b, prof('AS', null, 70, 2));
  a.add(b, prof('TO', null, 60, 6));
  a.add(b, prof('FONO', null, 60));
  a.add(b, [['Oficinas', 'mensal', 20, 'oficinas', { cargo: 'OFICINEIRO', obs: 'Realizar no mínimo 20 oficinas/mês' }]]);
  a.add(b, [['Total do CAPS IJ', 'mensal', 631, AT, { resumo: true, obs: 'TOTAL: 631 atendimentos + grupos e oficinas' }]]);
}
{
  const b = { lote: L2, servico: 'CAPS_I', pag: pg('189', '60') };
  a.add(b, prof('PSIQUIATRA', 40, 170));
  a.add(b, prof('PSIQUIATRA', 20, 85));
  a.add(b, prof('PSICOLOGO', 40, 100, 6, 'Realizar no mínimo 100 atendimentos/mês + 6 grupos'));
  a.add(b, prof('PSICOLOGO', 20, 50, 3));
  a.add(b, prof('ENFERMEIRO', null, 100, 4));
  a.add(b, prof('AS', null, 80, 2));
  a.add(b, prof('TO', 30, 60, 4));
  a.add(b, [['Oficinas', 'mensal', 20, 'oficinas', { cargo: 'OFICINEIRO', obs: 'Realizar no mínimo 20 oficinas/mês' }]]);
  a.add(b, [['Total do CAPS I', 'mensal', 679, AT, { resumo: true, obs: 'TOTAL: 679 atendimentos + grupos e oficinas' }]]);
}
{
  const b = { lote: L2, servico: 'EMAD', pag: pg('190', '61') };
  a.add(b, prof('ENFERMEIRO', 40, 80));
  a.add(b, prof('MEDICO_CLINICO', 40, 60));
  a.add(b, prof('PSICOLOGO', 20, 20));
  a.add(b, prof('AS', 20, 20));
  a.add(b, prof('NUTRI', 40, 40));
  a.add(b, prof('FISIO', 30, 80));
  a.add(b, [['Atividades conforme Plano Terapêutico Domiciliar', 'mensal', null, null, { cargo: 'TEC_ENF', ch: null, obs: 'Técnico de Enfermagem: Conforme Plano Terapêutico Domiciliar' }]]);
}

// Lote 3 – Rede de Urgência e Emergência (metas por estabelecimento; ver observações dos grupos)
const GRUPOS_TXT: Record<string, string> = {
  'Grupo II': 'Grupo II – Exames e Procedimentos Diagnósticos: exames diagnósticos, laboratoriais, radiológicos, tomografias, eletrocardiograma, gasometria, glicemia capilar, testes rápidos e demais procedimentos descritos na relação.',
  'Grupo III': 'Grupo III – Consultas Médicas, Consultas de Enfermagem e Procedimentos Assistenciais: consultas médicas e de enfermagem, acolhimento com classificação de risco, administração de medicamentos, aferição de pressão arterial, cateterismos, inalação, oxigenoterapia, retirada de pontos, sondagens, reidratação oral, curativos e demais procedimentos correlatos.',
  'Grupo IV': 'Grupo IV – Procedimentos Cirúrgicos Ambulatoriais e Curativos Especializados: drenagens, excisões de lesões, suturas, retirada de corpos estranhos, remoção de cerúmen e outros.',
};
function grupos(servico: string, pag: string, linhas: [string, number, number][]) {
  a.add({ lote: L3, servico, pag }, linhas.map(([g, anual, mensal]): Row => [
    g, 'mensal', mensal, 'procedimentos',
    { obs: `Quantidade pactuada anual: ${anual.toLocaleString('pt-BR')}; mensal: ${mensal.toLocaleString('pt-BR')}. ${GRUPOS_TXT[g]}` },
  ]));
}
grupos('UPA_MARANDUBA', pg('195', '66'), [['Grupo II', 29478, 2457], ['Grupo III', 122860, 10238], ['Grupo IV', 1318, 110]]);
grupos('PA_IPIRANGUINHA', pg('195–196', '66–67'), [['Grupo II', 35806, 2984], ['Grupo III', 189078, 15756], ['Grupo IV', 1447, 121]]);
grupos('SENTINELA', pg('196', '67'), [['Grupo II', 8256, 688], ['Grupo III', 37804, 3151]]);
a.add({ lote: L3, servico: 'FARMACIA_24H', pag: pg('196', '67') }, [
  ['Santa Casa', 'mensal', 8003, 'medicamentos', { obs: 'Dispensar no mínimo 8.003 medicamentos' }],
  ['UPA Maranduba', 'mensal', 3500, 'medicamentos', { obs: 'Dispensar no mínimo 3.500 medicamentos' }],
  ['Total da Farmácia 24h', 'mensal', 11503, 'medicamentos', { resumo: true, obs: '11.503 medicamentos dispensados/mês' }],
]);
grupos('SAMU_OESTE', pg('196', '67'), [['Grupo III', 3033, 342]]);
grupos('SAMU_NORTE', pg('197', '68'), [['Grupo III', 1248, 126]]);
grupos('SAMU_SUL', pg('197', '68'), [['Grupo III', 3465, 367]]);
grupos('SAMU_CENTRO', pg('197', '68'), [['Grupo III', 5593, 587]]);
grupos('SAMU_AVANCADA', pg('198', '69'), [['Grupo III', 2233, 237]]);

// Lote 4
for (const [servico, pag] of [['CRA_CENTRAL', pg('201', '72')], ['CRA_SUL', pg('201', '72')]] as [string, string][]) {
  const b = { lote: L4, servico, pag };
  a.add(b, [['Atendimentos', 'mensal', 60, AT, { cargo: 'VET_CLINICO', ch: 20, obs: 'Realizar no mínimo 60 atendimentos/mês por profissional (20h semanais)' }]]);
  a.add(b, [['Castrações', 'mensal', 250, 'castrações', { cargo: 'VET_CIRURGIAO', ch: 40, obs: 'Realizar no mínimo 250 castrações/mês (40h semanais)' }]]);
  a.add(b, [['Total do serviço', 'mensal', 310, null, { resumo: true, obs: 'TOTAL: 310 atendimentos + castrações' }]]);
}
{
  const b = { lote: L4, servico: 'UVZ', pag: pg('201', '72') };
  a.add(b, [['Atendimentos', 'mensal', 100, AT, { cargo: 'VET_CLINICO', ch: 40, obs: 'Realizar no mínimo 100 atendimentos/mês (40h semanais)' }]]);
  a.add(b, [['Atividades diárias, semanais e mensais (POP)', 'mensal', null, null, { cargo: 'TRATADOR', ch: null, obs: 'Tratadores de Animais/12×36h: Realizar as atividades diárias, semanais e mensais previstas no POP da Unidade' }]]);
  a.add(b, [['Total do serviço', 'mensal', 100, null, { resumo: true, obs: 'TOTAL: 100 atendimentos + atividades' }]]);
}

export const ITENS_ADITIVO: ItemSeed[] = a.itens;

// ============================================================================
// Modelos (versões do plano de trabalho)
// ============================================================================
export const MODELOS = [
  {
    id: MODELO_ORIGINAL_ID,
    versao: 'Contrato original',
    descricao:
      'Plano de Trabalho do Contrato nº 69/2025 (sem aditivo): metas de medição para pagamento dos Lotes I a IV. ' +
      'Metas transcritas como impressas no Processo 10429/2025.',
    vigencia_inicio: '',
    vigencia_fim: '',
    aditivo_id: null as string | null,
    fonte_documento: FONTE_ORIGINAL,
    itens: ITENS_ORIGINAL,
    qualitativas: QUALITATIVAS_ORIGINAL,
    indicadores: INDICADORES_ORIGINAL,
  },
  {
    id: MODELO_ADITIVO_ID,
    versao: '1º Aditivo',
    descricao:
      'Plano de Trabalho alterado pelo 1º Aditivo (metas 2026/2027), vigente a partir de 10/07/2026 (Julho/2026 é a primeira competência). ' +
      'O aditivo não traz quadro próprio para Auxiliar de Cirurgião Dentista (ASB): por isso não há metas de ASB nesta versão. ' +
      'A relação de procedimentos dos Grupos II, III e IV não tem caráter exaustivo e permanece aberta à inclusão de procedimentos incorporados, habilitados ou regulamentados pelo Ministério da Saúde e constantes na Tabela SIGTAP/SIA-SUS; ' +
      'o total deve considerar eventuais inclusões futuras pactuadas entre as partes. Dados da série histórica das unidades de janeiro de 2024 a junho de 2026 (BPA, tabela SIGTAP).',
    vigencia_inicio: ADITIVO_01_INICIO,
    vigencia_fim: '',
    aditivo_id: ADITIVO_ID as string | null,
    fonte_documento: FONTE_ADITIVO,
    itens: ITENS_ADITIVO,
    qualitativas: QUALITATIVAS_ADITIVO,
    indicadores: INDICADORES_ADITIVO,
  },
];
