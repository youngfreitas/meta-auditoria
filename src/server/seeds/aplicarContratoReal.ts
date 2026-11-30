import type Database from 'better-sqlite3';
import { modeloParaCompetencia } from '../../domain/planoTrabalho';
import {
  ADITIVO_REAL,
  CARGOS,
  CONTRATO_ID,
  CONTRATO_REAL,
  LOTES,
  MIGRACAO_ID,
  MODELOS,
  MODELO_ORIGINAL_ID,
} from './contrato69_2025';

type Db = Database.Database;

/** Ids criados pela antiga carga de demonstração (seedInitialData). Só estes são removidos. */
const DEMO = {
  profissionais: ['prof-acs-luciana', 'prof-acs-marcos', 'prof-acs-camila', 'prof-acs-rodrigo', 'prof-med-carlos', 'prof-enf-juliana', 'prof-dent-marina', 'prof-med-fernanda-multi'],
  equipes: ['team-pereque-1', 'team-pereque-esb', 'team-centro-1', 'team-maranduba-1', 'team-emulti-norte', 'team-cem-ambulatorio'],
  unidades: ['unit-pereque-acu', 'unit-centro', 'unit-maranduba', 'unit-ipiranguinha', 'unit-itamambuca', 'unit-cem', 'unit-upa', 'unit-ccz'],
  itens: [
    'item-acs-visita', 'item-acs-grupo', 'item-acs-reuniao', 'item-acs-demandas', 'item-acs-total',
    'item-med-consultas', 'item-med-visitas', 'item-med-reuniao',
    'item-enf-consultas', 'item-enf-visitas', 'item-enf-reuniao',
    'item-dent-atendimentos', 'item-dent-procedimentos', 'item-dent-reuniao',
    'item-team-reuniao-emulti',
  ],
  modelo: 'modelo-base-2026',
  tr: 'tr-contrato-69-2025',
  aditivo: 'ta-01-contrato-69-2025',
  apostilamento: 'ap-01-contrato-69-2025',
  competencias: ['2026-01', '2026-02'],
};

const marks = (n: number) => Array(n).fill('?').join(',');

/** Remove a demonstração antiga pelos ids conhecidos; nunca apaga o que o usuário cadastrou. */
function removerDemonstracao(db: Db) {
  const removidos: Record<string, number> = {};
  const run = (chave: string, sql: string, params: unknown[] = []) => {
    removidos[chave] = (removidos[chave] || 0) + db.prepare(sql).run(...params).changes;
  };
  const profs = DEMO.profissionais;

  // Vínculos dos profissionais demo (cascateia metas, produção e população ACS).
  run('vinculos', `DELETE FROM vinculos_mensais WHERE professional_id IN (${marks(profs.length)})`, profs);
  // Metas de equipe das equipes demo (produções caem em cascata).
  run('metas_equipe', `DELETE FROM vinculo_metas WHERE team_id IN (${marks(DEMO.equipes.length)})`, DEMO.equipes);
  run('profissionais', `DELETE FROM professionals WHERE id IN (${marks(profs.length)})`, profs);
  // Equipes e unidades demo, somente se nenhum vínculo (do usuário) ainda as referenciar.
  run('equipes', `DELETE FROM teams WHERE id IN (${marks(DEMO.equipes.length)})
    AND id NOT IN (SELECT team_id FROM vinculos_mensais WHERE team_id IS NOT NULL)`, DEMO.equipes);
  run('unidades', `DELETE FROM units WHERE id IN (${marks(DEMO.unidades.length)})
    AND id NOT IN (SELECT unit_id FROM vinculos_mensais)`, DEMO.unidades);

  run('itens', `DELETE FROM meta_modelo_itens WHERE id IN (${marks(DEMO.itens.length)})
    AND id NOT IN (SELECT meta_modelo_item_id FROM vinculo_metas)`, DEMO.itens);

  // Cargos que só existiam na demonstração, se nada mais os referencia.
  run('cargos', `DELETE FROM cargos WHERE id IN ('cargo-fisioterapeuta-emulti', 'cargo-cardiologista')
    AND id NOT IN (SELECT cargo_id FROM vinculos_mensais)
    AND id NOT IN (SELECT cargo_id FROM meta_modelo_itens WHERE cargo_id IS NOT NULL)`);
  run('termo_referencia', 'DELETE FROM contract_termo_referencia WHERE id = ?', [DEMO.tr]);
  run('apostilamentos', 'DELETE FROM contract_apostilamentos WHERE id = ?', [DEMO.apostilamento]);
  run('aditivo_ficticio', 'DELETE FROM contract_aditivos WHERE id = ?', [DEMO.aditivo]);

  // Competências demo só saem se ficaram vazias.
  run('competencias', `DELETE FROM competencias WHERE id IN (${marks(DEMO.competencias.length)})
    AND id NOT IN (SELECT competencia_id FROM vinculos_mensais)`, DEMO.competencias);
  return removidos;
}

/**
 * Carga do contrato real (Contrato 69/2025 + 1º aditivo). Idempotente: roda uma única vez,
 * registrada em `schema_migrations`. Em banco novo cria tudo; em banco antigo troca a demonstração.
 */
export function aplicarContratoReal(db: Db): boolean {
  if (db.prepare('SELECT 1 FROM schema_migrations WHERE id = ?').get(MIGRACAO_ID)) return false;

  db.transaction(() => {
    const existiaContrato = !!db.prepare('SELECT 1 FROM contracts WHERE id = ?').get(CONTRATO_ID);
    const removidos = existiaContrato ? removerDemonstracao(db) : {};

    // 1. Contrato (mesmo id para não quebrar FKs). Valores/datas desconhecidos ficam em branco e pendentes.
    const c = CONTRATO_REAL;
    const pendentes = JSON.stringify(c.campos_pendentes);
    if (existiaContrato) {
      db.prepare(`
        UPDATE contracts SET titulo = ?, numero_processo = ?, entidade = ?, cnpj = ?, cnes_entidade = ?,
          documento_referencia = ?, plano_trabalho = ?, valor_global = NULL, valor_mensal = NULL,
          gestor_responsavel = NULL, vigencia_inicio = '', vigencia_fim = '', campos_pendentes = ?
        WHERE id = ?
      `).run(c.titulo, c.numero_processo, c.entidade, c.cnpj, c.cnes_entidade, c.documento_referencia, c.plano_trabalho, pendentes, CONTRATO_ID);
    } else {
      db.prepare(`
        INSERT INTO contracts (id, numero_processo, titulo, tipo, entidade, cnpj, cnes_entidade, vigencia_inicio, vigencia_fim,
          status_vigencia, valor_global, valor_mensal, gestor_responsavel, documento_referencia, plano_trabalho, campos_pendentes)
        VALUES (?, ?, ?, 'contrato_gestao', ?, ?, ?, '', '', 'vigente', NULL, NULL, NULL, ?, ?, ?)
      `).run(CONTRATO_ID, c.numero_processo, c.titulo, c.entidade, c.cnpj, c.cnes_entidade, c.documento_referencia, c.plano_trabalho, pendentes);
    }

    const insLote = db.prepare('INSERT OR IGNORE INTO contract_lots (id, contract_id, numero, area) VALUES (?, ?, ?, ?)');
    for (const l of LOTES) insLote.run(l.id, CONTRATO_ID, l.numero, l.area);

    // 2. Aditivo real (valores e prazo final pendentes).
    const ad = ADITIVO_REAL;
    db.prepare(`
      INSERT OR REPLACE INTO contract_aditivos (id, contract_id, numero, tipo, data_assinatura, vigencia_inicio, vigencia_fim,
        valor_acrescimo, valor_supressao, novo_valor_global, novo_valor_mensal, objeto_justificativa)
      VALUES (?, ?, ?, ?, ?, ?, NULL, 0, 0, NULL, NULL, ?)
    `).run(ad.id, CONTRATO_ID, ad.numero, ad.tipo, ad.data_assinatura, ad.vigencia_inicio, ad.objeto_justificativa);

    // 3. Cargos (ids existentes preservados).
    const insCargo = db.prepare('INSERT OR IGNORE INTO cargos (id, nome, cbo, is_acs) VALUES (?, ?, ?, ?)');
    for (const cg of Object.values(CARGOS)) insCargo.run(cg.id, cg.nome, cg.cbo, cg.cbo === '515105' ? 1 : 0);

    // 4. Modelos, itens, qualitativas e indicadores.
    const insModelo = db.prepare(`
      INSERT OR REPLACE INTO meta_modelos (id, versao, descricao, vigencia_inicio, vigencia_fim, contrato_id, aditivo_id, fonte_documento)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insItem = db.prepare(`
      INSERT OR REPLACE INTO meta_modelo_itens (id, modelo_id, contrato_id, cargo_id, tipo_equipe, codigo_atividade, descricao_atividade,
        natureza, periodicidade, quantidade_referencia, is_total_resumo, ordem, lote_id, servico, carga_horaria_ref,
        unidade_medida, observacao, fonte_pagina)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insQual = db.prepare(`
      INSERT OR REPLACE INTO plano_metas_qualitativas (id, modelo_id, lote_id, grupo, meta, indicador, ano_1, valor_ano_1, ano_2, valor_ano_2, fonte_pagina, ordem)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insInd = db.prepare(`
      INSERT OR REPLACE INTO plano_indicadores (id, modelo_id, codigo, titulo, descricao, criterios, fonte_pagina)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const m of MODELOS) {
      insModelo.run(m.id, m.versao, m.descricao, m.vigencia_inicio, m.vigencia_fim, CONTRATO_ID, m.aditivo_id, m.fonte_documento);
      for (const it of m.itens) {
        insItem.run(
          it.id, m.id, CONTRATO_ID, it.cargo_key ? CARGOS[it.cargo_key].id : null, it.tipo_equipe, it.codigo, it.descricao,
          it.natureza, it.periodicidade, it.quantidade_referencia, it.is_total_resumo, it.ordem, it.lote_id, it.servico,
          it.carga_horaria_ref, it.unidade_medida, it.observacao, it.fonte_pagina,
        );
      }
      m.qualitativas.forEach((q, i) => {
        insQual.run(`${m.id}-q${String(i + 1).padStart(3, '0')}`, m.id, q.lote, q.grupo, q.meta, q.indicador, q.ano1, q.v1, q.ano2, q.v2, q.pag, i + 1);
      });
      for (const ind of m.indicadores) {
        insInd.run(`${m.id}-${ind.codigo}`, m.id, ind.codigo, ind.titulo, ind.descricao, JSON.stringify(ind.criterios), ind.pag);
      }
    }

    // Itens que sobraram no modelo demo (cadastrados à mão ou ainda referenciados) passam ao plano original.
    db.prepare('UPDATE meta_modelo_itens SET modelo_id = ? WHERE modelo_id = ?').run(MODELO_ORIGINAL_ID, DEMO.modelo);

    // 5. Competências que restaram do modelo demo passam ao modelo correto do mês.
    const modelos = db.prepare('SELECT id, vigencia_inicio FROM meta_modelos WHERE contrato_id = ?').all(CONTRATO_ID) as any[];
    for (const comp of db.prepare("SELECT id, ano, mes FROM competencias WHERE meta_versao_id = ?").all(DEMO.modelo) as any[]) {
      const alvo = modeloParaCompetencia(comp.ano, comp.mes, modelos);
      if (alvo) db.prepare('UPDATE competencias SET meta_versao_id = ? WHERE id = ?').run(alvo.id, comp.id);
    }
    db.prepare('DELETE FROM meta_modelos WHERE id = ?').run(DEMO.modelo);

    if (existiaContrato) {
      db.prepare(`
        INSERT INTO audit_logs (id, user_id, user_nome, acao, entidade, entidade_id, valor_anterior, valor_novo, justificativa)
        VALUES (?, 'sistema', 'Sistema', 'CARGA_CONTRATO_REAL', 'CONTRATO', ?, ?, ?, ?)
      `).run(
        `log-${MIGRACAO_ID}`, CONTRATO_ID, JSON.stringify(removidos), 'Contrato nº 69/2025 e 1º aditivo (dados reais)',
        'Remoção dos dados de demonstração (apenas ids da carga inicial) e carga do plano de trabalho real',
      );
    }
    db.prepare('INSERT INTO schema_migrations (id) VALUES (?)').run(MIGRACAO_ID);
  })();
  return true;
}
