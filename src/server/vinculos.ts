import { db } from './db';
import { calculateMonthlyTarget } from '../domain/redistribution';
import { selecionarItensDoModelo, servicosAceitos } from '../domain/planoTrabalho';

/**
 * Gera as metas individuais do vínculo a partir do modelo (versão do plano) da competência,
 * filtrando por cargo, serviço da unidade (`units.servico_plano`) e carga horária de referência.
 */
export function gerarMetasDoVinculo(vinculoId: string, competenciaId: string, cargoId?: string) {
  const v = db.prepare(`
    SELECT v.cargo_id, v.carga_horaria, u.servico_plano, u.lote_id, t.tipo AS tipo_equipe
    FROM vinculos_mensais v
    JOIN units u ON u.id = v.unit_id
    LEFT JOIN teams t ON t.id = v.team_id
    WHERE v.id = ?
  `).get(vinculoId) as any;
  const comp = db.prepare('SELECT meta_versao_id FROM competencias WHERE id = ?').get(competenciaId) as any;
  if (!v || !comp) return;

  const candidatos = db.prepare(
    `SELECT * FROM meta_modelo_itens WHERE modelo_id = ? AND cargo_id = ? ORDER BY ordem`,
  ).all(comp.meta_versao_id, cargoId ?? v.cargo_id) as any[];
  const metaItems = selecionarItensDoModelo(candidatos, {
    cargo_id: cargoId ?? v.cargo_id,
    carga_horaria: v.carga_horaria,
    servicos: servicosAceitos(v.servico_plano, v.lote_id, v.tipo_equipe),
  });

  const ins = db.prepare(`
    INSERT OR IGNORE INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
    VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of metaItems) {
    const metaMensal = calculateMonthlyTarget(item.quantidade_referencia, item.periodicidade) ?? 0;
    ins.run(
      `vm-${vinculoId}-${item.id}`, competenciaId, vinculoId, item.id,
      item.descricao_atividade, item.periodicidade, item.quantidade_referencia, metaMensal, item.is_total_resumo, item.ordem,
    );
  }
}

/** Gera as metas de equipe (ex.: reunião mensal da eMulti) da equipe a partir do modelo da competência. */
export function gerarMetasDaEquipe(teamId: string, competenciaId: string) {
  const team = db.prepare('SELECT tipo FROM teams WHERE id = ?').get(teamId) as any;
  const comp = db.prepare('SELECT meta_versao_id FROM competencias WHERE id = ?').get(competenciaId) as any;
  if (!team || !comp) return;
  const itens = db.prepare(`
    SELECT * FROM meta_modelo_itens
    WHERE modelo_id = ? AND natureza = 'equipe' AND LOWER(COALESCE(tipo_equipe, '')) = LOWER(?)
    ORDER BY ordem
  `).all(comp.meta_versao_id, team.tipo) as any[];
  const ins = db.prepare(`
    INSERT OR IGNORE INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
    VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const it of itens) {
    ins.run(
      `vm-${teamId}-${competenciaId}-${it.id}`, competenciaId, teamId, it.id, it.descricao_atividade, it.periodicidade,
      it.quantidade_referencia, calculateMonthlyTarget(it.quantidade_referencia, it.periodicidade) ?? 0, it.is_total_resumo, it.ordem,
    );
  }
}

export function limparPopulacao(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = parseInt(String(valor), 10);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}
