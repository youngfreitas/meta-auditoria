import { db } from './db';
import { calculateMonthlyTarget } from '../domain/redistribution';

/** Gera as metas individuais do vínculo a partir dos itens do modelo do cargo. */
export function gerarMetasDoVinculo(vinculoId: string, competenciaId: string, cargoId: string) {
  const metaItems = db.prepare(`SELECT * FROM meta_modelo_itens WHERE cargo_id = ? ORDER BY ordem`).all(cargoId) as any[];
  const ins = db.prepare(`
    INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
    VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of metaItems) {
    const metaMensal = calculateMonthlyTarget(item.quantidade_referencia, item.periodicidade) ?? 0;
    ins.run(
      `vm-${vinculoId}-${item.id}`, competenciaId, vinculoId, item.id,
      item.descricao_atividade, item.periodicidade, item.quantidade_referencia, metaMensal, item.is_total_resumo, item.ordem
    );
  }
}

export function limparPopulacao(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = parseInt(String(valor), 10);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}
