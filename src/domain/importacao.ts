export interface LinhaImportacao {
  linha: number;
  codigo: string;
  profissional: string;
  unidade: string;
  atividade: string;
  /** undefined = coluna ausente/branca (não altera); number = valor informado. */
  populacao?: number;
  /** Uma posição por semana: undefined = em branco (não altera). */
  prod: (number | undefined)[];
  erros: string[];
}

export interface AlvoMeta { meta_id: string; vinculo_id: string; profissional: string; unidade: string; atividade: string; is_acs: boolean }

export interface ResultadoImportacao {
  updates: { vinculo_meta_id: string; semana: number; quantidade: number | null }[];
  populacoes: { vinculo_id: string; populacao: number }[];
  casadas: number;
  semCorrespondencia: LinhaImportacao[];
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
export function lerLinha(row: Record<string, any>, idx: number): LinhaImportacao {
  const erros: string[] = [];
  const codigo = String(pegar(row, ['Código (não alterar)', 'Código', 'codigo']) ?? '').trim();
  const profissional = String(pegar(row, ['Profissional', 'Nome do Profissional', 'nome']) ?? '').trim();
  const unidade = String(pegar(row, ['Unidade', 'Nome da Unidade']) ?? '').trim();
  const atividade = String(pegar(row, ['Atividade', 'descricao_atividade']) ?? '').trim();
  if (!codigo && !profissional) erros.push('Informe o código da meta ou o nome do profissional.');
  if (!codigo && !atividade) erros.push('Informe a atividade.');
  const prod = [1, 2, 3, 4].map((s) => numero(pegar(row, [`Produção S${s}`, `S${s}`, `Produção semana ${s}`]), `Semana ${s}`, erros));
  const populacao = numero(pegar(row, ['População vinculada (ACS)', 'População Vinculada (ACS)']), 'População', erros);
  return { linha: idx + 2, codigo, profissional, unidade, atividade, populacao, prod, erros };
}

/** Liga cada linha à meta correta: pelo código (exato) ou, na falta dele, por profissional + unidade + atividade. */
export function casarLinhas(linhas: LinhaImportacao[], alvos: AlvoMeta[]): ResultadoImportacao {
  const porId = new Map(alvos.map((a) => [a.meta_id, a]));
  const res: ResultadoImportacao = { updates: [], populacoes: [], casadas: 0, semCorrespondencia: [] };
  const popVistas = new Set<string>();
  for (const l of linhas) {
    if (l.erros.length) continue;
    let alvo: AlvoMeta | undefined;
    if (l.codigo) alvo = porId.get(l.codigo);
    else {
      const cands = alvos.filter((a) => norm(a.profissional) === norm(l.profissional)
        && (!l.unidade || norm(a.unidade) === norm(l.unidade))
        && (norm(a.atividade) === norm(l.atividade) || norm(a.atividade).includes(norm(l.atividade)) || norm(l.atividade).includes(norm(a.atividade))));
      if (cands.length === 1) alvo = cands[0];
    }
    if (!alvo) { res.semCorrespondencia.push(l); continue; }
    res.casadas++;
    l.prod.forEach((q, i) => { if (q !== undefined) res.updates.push({ vinculo_meta_id: alvo!.meta_id, semana: i + 1, quantidade: q }); });
    if (l.populacao !== undefined && alvo.is_acs && !popVistas.has(alvo.vinculo_id)) {
      popVistas.add(alvo.vinculo_id);
      res.populacoes.push({ vinculo_id: alvo.vinculo_id, populacao: l.populacao });
    }
  }
  return res;
}
