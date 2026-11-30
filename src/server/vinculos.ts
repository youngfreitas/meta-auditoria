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

export interface DiffMetas {
  ganhas: MetaPrevia[];
  perdidas: { id: string; descricao: string; ref_id: string }[];
}

/** Compara as metas ativas do vínculo com as que o cargo/unidade/carga atuais geram (sem gravar). */
export function diffMetasDoVinculo(vinculoId: string, competenciaId: string): DiffMetas {
  const v = db.prepare('SELECT cargo_id, carga_horaria, unit_id FROM vinculos_mensais WHERE id = ?').get(vinculoId) as any;
  if (!v) return { ganhas: [], perdidas: [] };
  const desejadas = previaMetasDoVinculo(competenciaId, v.unit_id, v.cargo_id, v.carga_horaria);
  const ativas = db.prepare(`SELECT id, descricao_atividade, COALESCE(meta_modelo_item_id, meta_avulsa_id) AS ref_id
    FROM vinculo_metas WHERE vinculo_id = ? AND arquivada_em IS NULL`).all(vinculoId) as any[];
  const refsAtivas = new Set(ativas.map((a) => a.ref_id));
  const refsDesejadas = new Set(desejadas.map((d) => d.ref_id));
  return {
    ganhas: desejadas.filter((d) => !refsAtivas.has(d.ref_id)),
    perdidas: ativas.filter((a) => !refsDesejadas.has(a.ref_id)).map((a) => ({ id: a.id, descricao: a.descricao_atividade, ref_id: a.ref_id })),
  };
}

/**
 * Deixa as metas do vínculo iguais às que o cargo gera: as que deixaram de valer são ARQUIVADAS (a produção
 * lançada fica preservada) e as novas são criadas ou reativadas (se já existiam arquivadas).
 */
export function gerarMetasDoVinculo(vinculoId: string, competenciaId: string, _cargoId?: string, motivo = 'alteracao_vinculo'): DiffMetas {
  const diff = diffMetasDoVinculo(vinculoId, competenciaId);
  const arq = db.prepare('UPDATE vinculo_metas SET arquivada_em = CURRENT_TIMESTAMP, arquivada_motivo = ? WHERE id = ?');
  for (const p of diff.perdidas) arq.run(motivo, p.id);
  const existente = db.prepare('SELECT id FROM vinculo_metas WHERE vinculo_id = ? AND (meta_modelo_item_id = ? OR meta_avulsa_id = ?)');
  const reativar = db.prepare('UPDATE vinculo_metas SET arquivada_em = NULL, arquivada_motivo = NULL, ordem = ? WHERE id = ?');
  const ins = db.prepare(`
    INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, meta_modelo_item_id, meta_avulsa_id, descricao_atividade, periodicidade,
      quantidade_referencia, meta_mensal, is_total_resumo, ordem)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const m of diff.ganhas) {
    const ex = existente.get(vinculoId, m.ref_id, m.ref_id) as { id: string } | undefined;
    if (ex) { reativar.run(m.ordem, ex.id); continue; }
    ins.run(`vm-${vinculoId}-${m.ref_id}`, competenciaId, vinculoId, m.origem === 'plano' ? m.ref_id : null, m.origem === 'avulsa' ? m.ref_id : null,
      m.descricao, m.periodicidade, m.quantidade_referencia, m.meta_mensal, m.is_total_resumo, m.ordem);
  }
  return diff;
}

export function limparPopulacao(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = parseInt(String(valor), 10);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}
