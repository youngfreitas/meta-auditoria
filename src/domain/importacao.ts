export interface LinhaImportacao {
  linha: number;
  codigo: string;
  profissional: string;
  unidade: string;
  /** CNES normalizado (7 dígitos) quando informado. */
  cnes: string;
  cbo: string;
  atividade: string;
  /** Linha no formato do CSV extraído do PEC (semana_1…, total_mes). */
  pec?: boolean;
  /** Colunas informativas do PEC (não gravadas). */
  deCidZ760Z01?: number;
  deCiapA98?: number;
  /** undefined = coluna ausente/branca (não altera); number = valor informado. */
  populacao?: number;
  /** Uma posição por semana: undefined = em branco (não altera). */
  prod: (number | undefined)[];
  erros: string[];
}

export interface AlvoMeta { meta_id: string; vinculo_id: string; profissional: string; unidade: string; atividade: string; is_acs: boolean; cnes?: string; cbo?: string; emulti?: boolean }

export interface ResultadoImportacao {
  updates: { vinculo_meta_id: string; semana: number; quantidade: number | null }[];
  populacoes: { vinculo_id: string; populacao: number }[];
  casadas: number;
  semCorrespondencia: LinhaImportacao[];
  /** Motivo da falha, por número de linha. */
  motivos: Record<number, string>;
  /** Números das linhas do arquivo que alimentam cada meta. */
  origens: Record<string, number[]>;
  /** Unidades do sistema sem CNES que foram casadas pelo nome (cadastre o CNES para casar com segurança). */
  unidadesSemCnes: string[];
}

export const MOTIVO_UNIDADE = 'unidade (CNES) não está na competência';
export const MOTIVO_PROFISSIONAL = 'profissional não encontrado nessa unidade';
export const MOTIVO_ATIVIDADE = 'atividade não existe para esse profissional';
export const MOTIVO_AMBIGUA = 'mais de uma meta possível';
export const MOTIVO_EMULTI = 'profissional não está em uma equipe eMulti';

/** Nome da atividade no CSV do PEC (normalizado) → nome da meta no sistema (normalizado). */
const ATIVIDADES_PEC: Record<string, string> = {
  'demanda espontanea': 'consulta demanda espontanea',
  'procedimentos de enfermagem': 'procedimento de enfermagem',
  'procedimentos odontologicos': 'procedimentos',
  'atribuicao da funcao / producao tecnica': 'atribuicao da funcao',
};

/** Atividades que no PEC saem por UBS e no sistema ficam na equipe eMulti (várias linhas somam em uma meta). */
const ATIVIDADES_EMULTI: Record<string, string> = {
  'atendimento individual': 'atuacao emulti',
  'atendimento compartilhado': 'atuacao emulti',
  'educacao em saude + atendimento em grupo (emulti)': 'atuacao emulti',
  'acao intersetorial': 'atuacao emulti',
  'reuniao por equipe (mensal)': 'reuniao por equipe',
};

/** Só dígitos, completando com zeros à esquerda até 7. Vazio se não houver dígitos. */
export function normalizarCnes(v: unknown): string {
  const d = String(v ?? '').replace(/\D/g, '');
  return d ? d.padStart(7, '0') : '';
}

export const norm = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

function pegar(row: Record<string, any>, nomes: string[]): any {
  const mapa = new Map(Object.keys(row).map((k) => [norm(k), row[k]]));
  for (const n of nomes) { const v = mapa.get(norm(n)); if (v !== undefined && v !== null && String(v).trim() !== '') return v; }
  return undefined;
}

function numero(v: unknown, rotulo: string, erros: string[]): number | undefined {
  if (v === undefined || v === null || String(v).trim() === '') return undefined;
  const n = Number(String(v).replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) { erros.push(`${rotulo}: "${v}" não é um número inteiro válido.`); return undefined; }
  return n;
}

/** Lê uma linha da planilha (modelo oficial ou colunas equivalentes). */
export function lerLinha(row: Record<string, any>, idx: number, totalSemanas = 4): LinhaImportacao {
  const erros: string[] = [];
  const codigo = String(pegar(row, ['Código (não alterar)', 'Código', 'codigo']) ?? '').trim();
  const profissional = String(pegar(row, ['Profissional', 'Nome do Profissional', 'nome']) ?? '').trim();
  const unidade = String(pegar(row, ['Unidade', 'Nome da Unidade']) ?? '').trim();
  const cnes = normalizarCnes(pegar(row, ['CNES', 'cnes']));
  const cbo = String(pegar(row, ['CBO', 'cbo']) ?? '').replace(/\D/g, '');
  const atividade = String(pegar(row, ['Atividade', 'descricao_atividade']) ?? '').trim();
  if (!codigo && !profissional) erros.push('Informe o código da meta ou o nome do profissional.');
  if (!codigo && !atividade) erros.push('Informe a atividade.');
  const prod = Array.from({ length: totalSemanas }, (_, i) => i + 1).map((s) => numero(pegar(row, [`Produção S${s}`, `S${s}`, `Produção semana ${s}`, `semana_${s}`, `Semana ${s}`]), `Semana ${s}`, erros));
  const populacao = numero(pegar(row, ['População vinculada (ACS)', 'População Vinculada (ACS)']), 'População', erros);
  const deCidZ760Z01 = numero(pegar(row, ['de_cid_z760_z01']), 'de_cid_z760_z01', erros);
  const deCiapA98 = numero(pegar(row, ['de_ciap_a98']), 'de_ciap_a98', erros);
  const pec = pegar(row, ['total_mes']) !== undefined;
  return { linha: idx + 2, pec, codigo, profissional, unidade, cnes, cbo, atividade, deCidZ760Z01, deCiapA98, populacao, prod, erros };
}

/** Liga cada linha à meta correta: pelo código (exato) ou, na falta dele, por unidade (CNES/nome) + profissional + atividade. */
export function casarLinhas(linhas: LinhaImportacao[], alvos: AlvoMeta[]): ResultadoImportacao {
  const porId = new Map(alvos.map((a) => [a.meta_id, a]));
  const res: ResultadoImportacao = { updates: [], populacoes: [], casadas: 0, semCorrespondencia: [], motivos: {}, origens: {}, unidadesSemCnes: [] };
  const semCnes = new Set<string>();
  const popVistas = new Set<string>();
  const soma = new Map<string, { vinculo_meta_id: string; semana: number; quantidade: number }>();
  const falha = (l: LinhaImportacao, motivo: string) => { res.semCorrespondencia.push(l); res.motivos[l.linha] = motivo; };

  for (const l of linhas) {
    if (l.erros.length) continue;
    let alvo: AlvoMeta | undefined;
    if (l.codigo) {
      alvo = porId.get(l.codigo);
      if (!alvo) { falha(l, 'código da meta não existe nesta competência'); continue; }
    } else {
      const unidadeOk = (a: AlvoMeta) => (l.cnes && a.cnes ? normalizarCnes(a.cnes) === l.cnes : !l.unidade || norm(a.unidade) === norm(l.unidade));
      const naUnidade = alvos.filter(unidadeOk);
      for (const a of naUnidade) if (!a.cnes && l.unidade) semCnes.add(a.unidade);
      if (!naUnidade.length) { falha(l, MOTIVO_UNIDADE); continue; }
      const original = norm(l.atividade);
      const emulti = l.pec ? ATIVIDADES_EMULTI[original] : undefined;
      // eMulti: a UBS da linha precisa existir na competência, mas a meta está na equipe eMulti do profissional.
      const doProf = (emulti ? alvos.filter((a) => a.emulti) : naUnidade).filter((a) => norm(a.profissional) === norm(l.profissional));
      if (!doProf.length) { falha(l, emulti ? MOTIVO_EMULTI : MOTIVO_PROFISSIONAL); continue; }
      const nl = emulti ?? original;
      let cands = doProf.filter((a) => norm(a.atividade) === nl);
      // No CSV do PEC só vale nome igual ou tradução conhecida: aproximação poderia gravar na meta errada.
      if (!cands.length && l.pec) cands = doProf.filter((a) => norm(a.atividade) === ATIVIDADES_PEC[nl]);
      if (!cands.length && !l.pec) cands = doProf.filter((a) => norm(a.atividade).includes(nl) || nl.includes(norm(a.atividade)));
      if (!cands.length) { falha(l, MOTIVO_ATIVIDADE); continue; }
      if (cands.length > 1 && l.cbo) {
        const porCbo = cands.filter((a) => a.cbo && a.cbo.replace(/\D/g, '') === l.cbo);
        if (porCbo.length) cands = porCbo;
      }
      if (cands.length > 1) { falha(l, MOTIVO_AMBIGUA); continue; }
      alvo = cands[0];
    }
    res.casadas++;
    if (l.prod.some((q) => q !== undefined)) (res.origens[alvo.meta_id] ||= []).push(l.linha);
    l.prod.forEach((q, i) => {
      if (q === undefined) return;
      const k = `${alvo!.meta_id}|${i + 1}`;
      const ex = soma.get(k);
      if (ex) ex.quantidade += q; else soma.set(k, { vinculo_meta_id: alvo!.meta_id, semana: i + 1, quantidade: q });
    });
    if (l.populacao !== undefined && alvo.is_acs && !popVistas.has(alvo.vinculo_id)) {
      popVistas.add(alvo.vinculo_id);
      res.populacoes.push({ vinculo_id: alvo.vinculo_id, populacao: l.populacao });
    }
  }
  res.updates = [...soma.values()];
  res.unidadesSemCnes = [...semCnes].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return res;
}

export type Update = ResultadoImportacao['updates'][number];

export interface Comparacao {
  /** Semanas vazias de metas em que nada lançado diverge do arquivo. */
  novos: Update[];
  iguais: Update[];
  /** Semanas das metas com alguma divergência: só são gravadas se o usuário pedir. `atual` ausente = semana vazia. */
  diferentes: (Update & { atual?: number })[];
}

/** Separa o que o arquivo traz em relação ao que já está lançado. Chave de `atuais`: `meta|semana`. */
export function compararComAtual(updates: Update[], atuais: Map<string, number>): Comparacao {
  const res: Comparacao = { novos: [], iguais: [], diferentes: [] };
  const atualDe = (u: Update) => atuais.get(`${u.vinculo_meta_id}|${u.semana}`);
  // A meta é tratada por inteiro: completar só as semanas vazias somaria o arquivo ao que já foi lançado
  // (ex.: total do mês digitado na semana 4).
  const divergentes = new Set(updates.filter((u) => atualDe(u) !== undefined && atualDe(u) !== u.quantidade).map((u) => u.vinculo_meta_id));
  for (const u of updates) {
    const atual = atualDe(u);
    if (atual === undefined && !divergentes.has(u.vinculo_meta_id)) res.novos.push(u);
    else if (atual === u.quantidade) res.iguais.push(u);
    else res.diferentes.push({ ...u, atual });
  }
  return res;
}
