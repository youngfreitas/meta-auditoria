import { db } from './db';
import { calculateMonthlyTarget } from '../domain/redistribution';
import { selecionarItensDoModelo, servicosAceitos } from '../domain/planoTrabalho';

export interface MetaPrevia {
  origem: 'plano' | 'avulsa';
  ref_id: string;
  codigo: string | null;
  descricao: string;
  periodicidade: string;
  quantidade_referencia: number | null;
  meta_mensal: number;
  is_total_resumo: number;
  ordem: number;
}

/**
 * Metas que um cargo gera para um vínculo: itens do plano (versão da competência) LIGADOS ao cargo em `cargo_metas`,
 * filtrados por serviço da unidade e carga horária, mais as metas avulsas ativas do cargo no contrato e lote da unidade.
 */
export function metasDoCargo(
  competenciaId: string,
  cargoId: string,
  unidade: { servico_plano: string | null; lote_id: string },
  cargaHoraria: number,
): MetaPrevia[] {
  const comp = db.prepare('SELECT meta_versao_id, contrato_id FROM competencias WHERE id = ?').get(competenciaId) as any;
  if (!comp) return [];
  const candidatos = db.prepare(`
    SELECT i.* FROM meta_modelo_itens i JOIN cargo_metas cm ON cm.meta_modelo_item_id = i.id
    WHERE i.modelo_id = ? AND cm.cargo_id = ? ORDER BY i.ordem
  `).all(comp.meta_versao_id, cargoId) as any[];
  const itens = selecionarItensDoModelo(candidatos, {
    cargo_id: cargoId, carga_horaria: cargaHoraria, servicos: servicosAceitos(unidade.servico_plano, unidade.lote_id),
    ligado: true,
  });
  const out: MetaPrevia[] = itens.map((i: any) => ({
    origem: 'plano', ref_id: i.id, codigo: i.codigo_atividade, descricao: i.descricao_atividade, periodicidade: i.periodicidade,
    quantidade_referencia: i.quantidade_referencia, meta_mensal: calculateMonthlyTarget(i.quantidade_referencia, i.periodicidade) ?? 0,
    is_total_resumo: i.is_total_resumo, ordem: i.ordem,
  }));
  const avulsas = db.prepare(`SELECT * FROM metas_avulsas WHERE ativa = 1 AND contrato_id = ? AND lote_id = ? AND cargo_id = ? ORDER BY criado_em, id`)
    .all(comp.contrato_id, unidade.lote_id, cargoId) as any[];
  avulsas.forEach((a, i) => out.push({
    origem: 'avulsa', ref_id: a.id, codigo: a.codigo, descricao: a.descricao, periodicidade: a.periodicidade,
    quantidade_referencia: a.quantidade_referencia, meta_mensal: calculateMonthlyTarget(a.quantidade_referencia, a.periodicidade) ?? 0,
    is_total_resumo: 0, ordem: 1000 + i,
  }));
  return out;
}

/** Pré-visualização (sem gravar) das metas que um vínculo teria. */
export function previaMetasDoVinculo(competenciaId: string, unitId: string, cargoId: string, cargaHoraria: number): MetaPrevia[] {
  const u = db.prepare('SELECT servico_plano, lote_id FROM units WHERE id = ?').get(unitId) as any;
  return u ? metasDoCargo(competenciaId, cargoId, u, cargaHoraria) : [];
}

/** Insere (ou reativa, se estiverem arquivadas) as metas do vínculo conforme o cargo atual. */
export function gerarMetasDoVinculo(vinculoId: string, competenciaId: string, cargoId?: string) {
  const v = db.prepare(`
    SELECT v.cargo_id, v.carga_horaria, v.unit_id FROM vinculos_mensais v WHERE v.id = ?
  `).get(vinculoId) as any;
  if (!v) return;
  const metas = previaMetasDoVinculo(competenciaId, v.unit_id, cargoId ?? v.cargo_id, v.carga_horaria);
  const ins = db.prepare(`
    INSERT OR IGNORE INTO vinculo_metas (id, competencia_id, vinculo_id, meta_modelo_item_id, meta_avulsa_id, descricao_atividade, periodicidade,
      quantidade_referencia, meta_mensal, is_total_resumo, ordem)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const reativar = db.prepare('UPDATE vinculo_metas SET arquivada_em = NULL, arquivada_motivo = NULL WHERE id = ?');
  for (const m of metas) {
    const id = `vm-${vinculoId}-${m.ref_id}`;
    ins.run(id, competenciaId, vinculoId, m.origem === 'plano' ? m.ref_id : null, m.origem === 'avulsa' ? m.ref_id : null,
      m.descricao, m.periodicidade, m.quantidade_referencia, m.meta_mensal, m.is_total_resumo, m.ordem);
    reativar.run(id);
  }
}

/** Arquiva (sem apagar) as metas ativas do vínculo que não estão em `manter` (ids de vinculo_metas). */
export function arquivarMetasDoVinculo(vinculoId: string, motivo: string, manter: Set<string> = new Set()) {
  const ativas = db.prepare('SELECT id FROM vinculo_metas WHERE vinculo_id = ? AND arquivada_em IS NULL').all(vinculoId) as { id: string }[];
  const arq = db.prepare('UPDATE vinculo_metas SET arquivada_em = CURRENT_TIMESTAMP, arquivada_motivo = ? WHERE id = ?');
  for (const m of ativas) if (!manter.has(m.id)) arq.run(motivo, m.id);
}

export function limparPopulacao(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = parseInt(String(valor), 10);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}
