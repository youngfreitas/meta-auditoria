export interface LinhaImportacao {
  linha: number;
  codigo: string;
  profissional: string;
  unidade: string;
  /** CNES normalizado (7 dígitos) quando informado. */
  cnes: string;
  cbo: string;
  atividade: string;
  /** Colunas informativas do PEC (não gravadas). */
  deCidZ760Z01?: number;
  deCiapA98?: number;
  /** undefined = coluna ausente/branca (não altera); number = valor informado. */
  populacao?: number;
  /** Uma posição por semana: undefined = em branco (não altera). */
  prod: (number | undefined)[];
  erros: string[];
}

export interface AlvoMeta { meta_id: string; vinculo_id: string; profissional: string; unidade: string; atividade: string; is_acs: boolean; cnes?: string; cbo?: string }

export interface ResultadoImportacao {
  updates: { vinculo_meta_id: string; semana: number; quantidade: number | null }[];
  populacoes: { vinculo_id: string; populacao: number }[];
  casadas: number;
  semCorrespondencia: LinhaImportacao[];
  /** Motivo da falha, por número de linha. */
  motivos: Record<number, string>;
}

export const MOTIVO_UNIDADE = 'unidade (CNES) não está na competência';
export const MOTIVO_PROFISSIONAL = 'profissional não encontrado nessa unidade';
export const MOTIVO_ATIVIDADE = 'atividade não existe para esse profissional';
export const MOTIVO_AMBIGUA = 'mais de uma meta possível';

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
  return { linha: idx + 2, codigo, profissional, unidade, cnes, cbo, atividade, deCidZ760Z01, deCiapA98, populacao, prod, erros };
}

/** Liga cada linha à meta correta: pelo código (exato) ou, na falta dele, por unidade (CNES/nome) + profissional + atividade. */
export function casarLinhas(linhas: LinhaImportacao[], alvos: AlvoMeta[]): ResultadoImportacao {
  const porId = new Map(alvos.map((a) => [a.meta_id, a]));
  const res: ResultadoImportacao = { updates: [], populacoes: [], casadas: 0, semCorrespondencia: [], motivos: {} };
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
      if (!naUnidade.length) { falha(l, MOTIVO_UNIDADE); continue; }
      const doProf = naUnidade.filter((a) => norm(a.profissional) === norm(l.profissional));
      if (!doProf.length) { falha(l, MOTIVO_PROFISSIONAL); continue; }
      const nl = norm(l.atividade);
      let cands = doProf.filter((a) => norm(a.atividade) === nl);
      if (!cands.length) cands = doProf.filter((a) => norm(a.atividade).includes(nl) || nl.includes(norm(a.atividade)));
      if (!cands.length) { falha(l, MOTIVO_ATIVIDADE); continue; }
      if (cands.length > 1 && l.cbo) {
        const porCbo = cands.filter((a) => a.cbo && a.cbo.replace(/\D/g, '') === l.cbo);
        if (porCbo.length) cands = porCbo;
      }
      if (cands.length > 1) { falha(l, MOTIVO_AMBIGUA); continue; }
      alvo = cands[0];
    }
    res.casadas++;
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
  return res;
}
