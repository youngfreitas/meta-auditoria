import type Database from 'better-sqlite3';
import { calculateRedistributionN, semanasPadrao, type PeriodoSemana } from '../domain/redistribution';

type Db = Database.Database;

export function gravarSemanas(db: Db, competenciaId: string, semanas: { data_inicio: string; data_fim: string }[]) {
  db.prepare('DELETE FROM competencia_semanas WHERE competencia_id = ?').run(competenciaId);
  const ins = db.prepare('INSERT INTO competencia_semanas (id, competencia_id, numero, data_inicio, data_fim) VALUES (?, ?, ?, ?, ?)');
  semanas.forEach((s, i) => ins.run(`${competenciaId}-s${i + 1}`, competenciaId, i + 1, s.data_inicio, s.data_fim));
}

/** Semanas da competência. Competência sem semanas (criada por caminho antigo) recebe as padrão. */
export function semanasDaCompetencia(db: Db, competenciaId: string): PeriodoSemana[] {
  const ler = () => db.prepare('SELECT numero, data_inicio, data_fim FROM competencia_semanas WHERE competencia_id = ? ORDER BY numero').all(competenciaId) as PeriodoSemana[];
  const atuais = ler();
  if (atuais.length) return atuais;
  const c = db.prepare('SELECT ano, mes FROM competencias WHERE id = ?').get(competenciaId) as { ano: number; mes: number } | undefined;
  if (!c) return [];
  gravarSemanas(db, competenciaId, semanasPadrao(c.ano, c.mes));
  return ler();
}

/** Produção lançada, indexada por meta: { vinculo_meta_id: { semana: quantidade|null } }. */
export function producoesPorMeta(db: Db, metaIds: string[]): Map<string, Map<number, number | null>> {
  const out = new Map<string, Map<number, number | null>>();
  if (metaIds.length === 0) return out;
  for (let i = 0; i < metaIds.length; i += 500) {
    const lote = metaIds.slice(i, i + 500);
    const rows = db.prepare(`SELECT vinculo_meta_id, semana, quantidade FROM producoes_semanais WHERE vinculo_meta_id IN (${lote.map(() => '?').join(',')})`).all(...lote) as any[];
    for (const r of rows) {
      if (!out.has(r.vinculo_meta_id)) out.set(r.vinculo_meta_id, new Map());
      out.get(r.vinculo_meta_id)!.set(r.semana, r.quantidade);
    }
  }
  return out;
}

/** Produção da competência inteira, indexada por meta. */
export function producoesDaCompetencia(db: Db, competenciaId: string): Map<string, Map<number, number | null>> {
  const out = new Map<string, Map<number, number | null>>();
  const rows = db.prepare('SELECT vinculo_meta_id, semana, quantidade FROM producoes_semanais WHERE competencia_id = ?').all(competenciaId) as any[];
  for (const r of rows) {
    if (!out.has(r.vinculo_meta_id)) out.set(r.vinculo_meta_id, new Map());
    out.get(r.vinculo_meta_id)!.set(r.semana, r.quantidade);
  }
  return out;
}

/** Meta + projeção por semana (N semanas) com as datas de cada período. */
export function calcularMeta<T extends { id: string; meta_mensal: number }>(
  meta: T,
  prod: Map<string, Map<number, number | null>>,
  periodos: PeriodoSemana[]
) {
  const doMeta = prod.get(meta.id);
  const r = calculateRedistributionN(meta.meta_mensal, periodos.map((p) => doMeta?.get(p.numero) ?? null));
  return {
    ...meta,
    semanas: r.semanas.map((w, i) => ({ numero: periodos[i].numero, inicio: periodos[i].data_inicio, fim: periodos[i].data_fim, meta: w.meta, producao: w.producao })),
    producaoMensal: r.producaoMensal,
    faltaCumprir: r.faltaCumprir,
    cumprimentoPercentual: r.cumprimentoPercentual,
    excedente: r.excedente,
  };
}
