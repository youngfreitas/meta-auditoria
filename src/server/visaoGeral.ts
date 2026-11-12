import type { Express } from 'express';
import { db } from './db';
import { linhasProducao, resumoPorUnidade } from './exportacao';

const pct = (prod: number, meta: number) => (meta > 0 ? Math.min(100, Math.round((prod / meta) * 100)) : 0);

function indicadoresCompetencia(c: any) {
  const linhas = linhasProducao(c.id).filter((l) => !l.total_resumo);
  const porUnidade = resumoPorUnidade(linhas);
  const comMeta = linhas.filter((l) => l.meta_mensal > 0);
  const atividades = new Map<string, { meta: number; prod: number }>();
  for (const l of comMeta) {
    const a = atividades.get(l.atividade) ?? { meta: 0, prod: 0 };
    a.meta += l.meta_mensal; a.prod += l.produzido; atividades.set(l.atividade, a);
  }
  const meta = comMeta.reduce((s, l) => s + l.meta_mensal, 0);
  const produzido = comMeta.reduce((s, l) => s + l.produzido, 0);
  return {
    id: c.id, nome: c.nome, ano: c.ano, mes: c.mes, estado: c.estado,
    profissionais: new Set(linhas.map((l) => l.profissional)).size,
    vinculos: (db.prepare('SELECT COUNT(*) n FROM vinculos_mensais WHERE competencia_id = ?').get(c.id) as any).n,
    metas: comMeta.length,
    atingidas: comMeta.filter((l) => l.falta === 0).length,
    meta_total: meta, produzido, falta: comMeta.reduce((s, l) => s + l.falta, 0), pct: pct(produzido, meta),
    lancamentos_pendentes: linhas.reduce((s, l) => s + l.prod.filter((p) => p === null).length, 0),
    por_unidade: porUnidade.map((u) => ({ unidade: u.unidade, profissionais: u.profissionais, meta_total: u.meta_total, produzido: u.produzido, pct: u.pct })),
    por_atividade: [...atividades.entries()].map(([atividade, a]) => ({ atividade, meta_total: a.meta, produzido: a.prod, pct: pct(a.prod, a.meta) }))
      .sort((x, y) => y.meta_total - x.meta_total).slice(0, 8),
  };
}

export function registerVisaoGeralRoutes(app: Express) {
  app.get('/api/visao-geral', (_req, res) => {
    const contratos = db.prepare('SELECT * FROM contracts ORDER BY vigencia_inicio DESC, titulo').all() as any[];
    res.json(contratos.map((ct) => {
      const comps = db.prepare('SELECT * FROM competencias WHERE contrato_id = ? ORDER BY ano, mes').all(ct.id) as any[];
      const count = (sql: string) => (db.prepare(sql).get(ct.id) as any).n as number;
      return {
        id: ct.id, titulo: ct.titulo, numero_processo: ct.numero_processo, tipo: ct.tipo, entidade: ct.entidade,
        vigencia_inicio: ct.vigencia_inicio, vigencia_fim: ct.vigencia_fim, status_vigencia: ct.status_vigencia,
        valor_global: ct.valor_global, valor_mensal: ct.valor_mensal,
        aditivos: count('SELECT COUNT(*) n FROM contract_aditivos WHERE contract_id = ?'),
        apostilamentos: count('SELECT COUNT(*) n FROM contract_apostilamentos WHERE contract_id = ?'),
        enquadrados: count('SELECT COUNT(DISTINCT professional_id) n FROM profissional_enquadramentos WHERE contract_id = ?'),
        unidades: count('SELECT COUNT(*) n FROM units WHERE lote_id IN (SELECT id FROM contract_lots WHERE contract_id = ?)'),
        competencias: comps.map(indicadoresCompetencia),
      };
    }));
  });
}
