import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import * as XLSX from 'xlsx';
import dotenv from 'dotenv';
import { db, initDatabase } from './src/server/db';
import { calculateRedistribution, calculateMonthlyTarget } from './src/domain/redistribution';
import { diagnoseInconsistencies } from './src/domain/inconsistencies';
import { registerAuthRoutes, registerAdminRoutes, recordAudit } from './src/server/routes-auth';
import { gerarMetasDoVinculo, gerarMetasDaEquipe, limparPopulacao } from './src/server/vinculos';
import { modeloParaCompetencia } from './src/domain/planoTrabalho';
import { registerDadosRoutes } from './src/server/routes-dados';
import { registerVisaoGeralRoutes } from './src/server/visaoGeral';
import { registerExportRoutes } from './src/server/exportacao';
import { registerCadastrosRoutes } from './src/server/routes-cadastros';
import { isCargoAcs } from './src/domain/acs';
import { pode } from './src/domain/permissoes';
import { guardaPermissoes } from './src/server/permissoesRotas';
import { bootstrapOperador, requireAuth, requireJsonMutation } from './src/server/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize DB schema & seed data
initDatabase();
bootstrapOperador();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// ==========================================
// API ROUTES
// ==========================================

// Autenticação (login/logout públicos) e, em seguida, tudo em /api exige sessão válida.
app.use('/api', requireJsonMutation);
registerAuthRoutes(app);
app.use('/api', requireAuth);
// Permissões por perfil (src/domain/permissoes.ts); mutações sem regra são negadas.
app.use('/api', guardaPermissoes);
// Administração: somente Operador (gestão de usuários, sessões, auditoria).
registerAdminRoutes(app);
registerDadosRoutes(app);

// Sistema de Diagnóstico e Notificação de Inconsistências
// Valida vínculos, metas contratuais, equipes, cargos e contratos/aditivos sem inventar metas.
app.get('/api/inconsistencias', (req, res) => {
  try {
    const { competencia_id } = req.query;
    const compId = competencia_id ? String(competencia_id) : '2026-01';

    const comp = db.prepare('SELECT * FROM competencias WHERE id = ?').get(compId) as any;
    if (!comp) return res.status(404).json({ error: 'Competência não encontrada' });

    // 1. Contracts with TR, Aditivos, Apostilamentos and registered Meta Itens
    const contracts = db.prepare('SELECT * FROM contracts').all() as any[];
    for (const c of contracts) {
      c.termo_referencia = db.prepare('SELECT * FROM contract_termo_referencia WHERE contract_id = ?').get(c.id) || null;
      c.aditivos = db.prepare('SELECT * FROM contract_aditivos WHERE contract_id = ? ORDER BY data_assinatura DESC').all(c.id);
      c.apostilamentos = db.prepare('SELECT * FROM contract_apostilamentos WHERE contract_id = ? ORDER BY data_emissao DESC').all(c.id);
      c.meta_itens = db.prepare(
        "SELECT * FROM meta_modelo_itens WHERE contrato_id = ? AND modelo_id = ? AND natureza != 'servico' ORDER BY ordem"
      ).all(c.id, comp.meta_versao_id);
    }

    // 2. Network entities
    const units = db.prepare('SELECT * FROM units').all() as any[];
    const teams = db.prepare('SELECT * FROM teams').all() as any[];
    const cargos = db.prepare('SELECT * FROM cargos').all() as any[];
    const professionals = db.prepare('SELECT * FROM professionals').all() as any[];

    // 3. Vínculos for this competência
    const vinculos = db.prepare('SELECT * FROM vinculos_mensais WHERE competencia_id = ?').all(compId) as any[];

    // 4. ACS Populacoes
    const popRows = db.prepare('SELECT vinculo_id, populacao FROM acs_populacao WHERE competencia_id = ?').all(compId) as any[];
    const acsPopulacoes: Record<string, number | null> = {};
    for (const pr of popRows) {
      acsPopulacoes[pr.vinculo_id] = pr.populacao;
    }

    // 5. Metas associadas aos vínculos
    const vinculoMetas = db.prepare('SELECT * FROM vinculo_metas WHERE competencia_id = ?').all(compId) as any[];

    // 6. Produções semanais registradas
    const prodRows = db.prepare('SELECT vinculo_meta_id, semana, quantidade FROM producoes_semanais WHERE competencia_id = ?').all(compId) as any[];
    const producoes: Record<string, Record<number, number | null>> = {};
    for (const pr of prodRows) {
      if (!producoes[pr.vinculo_meta_id]) producoes[pr.vinculo_meta_id] = {};
      producoes[pr.vinculo_meta_id][pr.semana] = pr.quantidade;
    }

    const resultado = diagnoseInconsistencies({
      competenciaId: compId,
      competenciaNome: comp.nome,
      competenciaEstado: comp.estado,
      contracts,
      units,
      teams,
      cargos,
      professionals,
      vinculos,
      acsPopulacoes,
      vinculoMetas,
      producoes,
    });

    res.json(resultado);
  } catch (err: any) {
    console.error('Erro ao diagnosticar inconsistências:', err);
    res.status(500).json({ error: 'Erro ao analisar inconsistências do sistema' });
  }
});

// 2. Competências
app.get('/api/competencias', (req, res) => {
  const comps = db.prepare(`
    SELECT c.*,
      co.titulo as contrato_titulo,
      co.numero_processo as contrato_processo,
      (SELECT COUNT(DISTINCT professional_id) FROM vinculos_mensais WHERE competencia_id = c.id) as total_profissionais,
      (SELECT COUNT(*) FROM vinculos_mensais WHERE competencia_id = c.id) as total_vinculos
    FROM competencias c
    JOIN contracts co ON co.id = c.contrato_id
    ORDER BY c.ano DESC, c.mes DESC
  `).all();
  res.json(comps);
});

app.post('/api/competencias', (req, res) => {
  const { id, nome, ano, mes, contrato_id, meta_versao_id } = req.body;
  if (!id || !nome || !ano || !mes || !contrato_id) {
    return res.status(400).json({ error: 'Campos obrigatórios ausentes' });
  }

  const existing = db.prepare('SELECT id FROM competencias WHERE id = ?').get(id);
  if (existing) {
    return res.status(400).json({ error: 'Competência com este identificador já existe' });
  }

  // Versão das metas: a pedida (se existir) ou a que vale para o mês (original até Jun/2026, aditivo a partir de Jul/2026).
  const modelos = db.prepare('SELECT id, vigencia_inicio FROM meta_modelos WHERE contrato_id = ?').all(contrato_id) as any[];
  const pedido = meta_versao_id ? modelos.find((m) => m.id === meta_versao_id) : null;
  const modelo = pedido || modeloParaCompetencia(Number(ano), Number(mes), modelos) || modelos[0];
  if (!modelo) return res.status(400).json({ error: 'Este contrato não tem nenhuma versão de metas (plano de trabalho) cadastrada.' });

  db.prepare(`
    INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id)
    VALUES (?, ?, ?, ?, 'em_preparacao', ?, ?)
  `).run(id, nome, ano, mes, contrato_id, modelo.id);

  recordAudit(req, 'CRIACAO', 'COMPETENCIA', id, null, { nome, ano, mes, meta_versao_id: modelo.id });
  res.json({ success: true, id, meta_versao_id: modelo.id });
});

// Change status (Aberta, Encerrada, Reaberta)
app.put('/api/competencias/:id/status', (req, res) => {
  const { id } = req.params;
  const { novo_estado, justificativa } = req.body;

  const comp = db.prepare('SELECT * FROM competencias WHERE id = ?').get(id) as any;
  if (!comp) {
    return res.status(404).json({ error: 'Competência não encontrada' });
  }

  if (comp.estado === 'encerrada' && novo_estado !== 'encerrada') {
    // Reabertura de competência encerrada exige justificativa formal obrigatória registrada em auditoria
    if (!pode(req.user!.perfil, 'competencia.reabrir')) {
      return res.status(403).json({ error: 'Somente o Operador pode reabrir uma competência encerrada.' });
    }
    if (!justificativa || justificativa.trim().length < 5) {
      return res.status(400).json({ error: 'É obrigatório informar a justificativa formal para reabrir a competência.' });
    }
  }

  db.prepare(`
    UPDATE competencias
    SET estado = ?,
        encerrada_em = CASE WHEN ? = 'encerrada' THEN CURRENT_TIMESTAMP ELSE NULL END,
        encerrada_por = CASE WHEN ? = 'encerrada' THEN ? ELSE NULL END
    WHERE id = ?
  `).run(novo_estado, novo_estado, novo_estado, req.user!.nome, id);

  recordAudit(req, `ALTERACAO_ESTADO_${novo_estado.toUpperCase()}`, 'COMPETENCIA', id, { estado: comp.estado }, { estado: novo_estado }, justificativa);
  res.json({ success: true, estado: novo_estado });
});

// Copy competência config (Section 3 & Section 15 criterion 13)
app.post('/api/competencias/:id/copiar', (req, res) => {
  const { id } = req.params; // target competencia id
  const { source_competencia_id } = req.body;

  const targetComp = db.prepare('SELECT * FROM competencias WHERE id = ?').get(id) as any;
  if (!targetComp) return res.status(404).json({ error: 'Competência de destino não encontrada' });
  if (targetComp.estado === 'encerrada') return res.status(400).json({ error: 'Não é possível alterar competência encerrada' });

  const sourceComp = db.prepare('SELECT * FROM competencias WHERE id = ?').get(source_competencia_id) as any;
  if (!sourceComp) return res.status(404).json({ error: 'Competência de origem não encontrada' });

  const sourceVinculos = db.prepare('SELECT * FROM vinculos_mensais WHERE competencia_id = ?').all(source_competencia_id) as any[];
  // Versões diferentes (ex.: Junho → Julho/2026): as metas são regeradas pelo modelo do destino, não copiadas.
  const regerar = sourceComp.meta_versao_id !== targetComp.meta_versao_id;

  const tx = db.transaction(() => {
    let copiedCount = 0;
    for (const v of sourceVinculos) {
      const newVinculoId = `vinc-${v.professional_id}-${id}`;
      const exists = db.prepare('SELECT id FROM vinculos_mensais WHERE id = ?').get(newVinculoId);
      if (!exists) {
        db.prepare(`
          INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, team_id, cargo_id, carga_horaria, data_entrada, data_saida)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(newVinculoId, id, v.professional_id, v.unit_id, v.team_id, v.cargo_id, v.carga_horaria, v.data_entrada, v.data_saida);

        // Copy ACS population as a suggested value (if exists)
        const cargoOrigem = db.prepare('SELECT cbo FROM cargos WHERE id = ?').get(v.cargo_id) as any;
        const acsPop = isCargoAcs(cargoOrigem?.cbo)
          ? db.prepare('SELECT populacao FROM acs_populacao WHERE vinculo_id = ?').get(v.id) as any
          : undefined;
        if (acsPop !== undefined) {
          db.prepare(`
            INSERT INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by)
            VALUES (?, ?, ?, ?, ?)
          `).run(`pop-${newVinculoId}`, newVinculoId, id, acsPop?.populacao ?? null, `Sugerido de ${sourceComp.nome}`);
        }

        // Copy goals for this vinculo (ou regera pelo modelo do destino)
        const sourceMetas = regerar ? [] : db.prepare('SELECT * FROM vinculo_metas WHERE vinculo_id = ?').all(v.id) as any[];
        if (regerar) gerarMetasDoVinculo(newVinculoId, id);
        for (const m of sourceMetas) {
          const newMetaId = `vm-${newVinculoId}-${m.meta_modelo_item_id}`;
          db.prepare(`
            INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
            VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            newMetaId,
            id,
            newVinculoId,
            m.meta_modelo_item_id,
            m.descricao_atividade,
            m.periodicidade,
            m.quantidade_referencia,
            m.meta_mensal,
            m.is_total_resumo,
            m.ordem
          );
        }

        copiedCount++;
      }
    }

    // Copy team goals
    const sourceTeamMetas = db.prepare('SELECT * FROM vinculo_metas WHERE competencia_id = ? AND team_id IS NOT NULL').all(source_competencia_id) as any[];
    if (regerar) {
      for (const teamId of new Set(sourceTeamMetas.map((tm) => tm.team_id as string))) gerarMetasDaEquipe(teamId, id);
    }
    for (const tm of regerar ? [] : sourceTeamMetas) {
      const newTeamMetaId = `vm-${tm.team_id}-${id}-${tm.meta_modelo_item_id}`;
      const exists = db.prepare('SELECT id FROM vinculo_metas WHERE id = ?').get(newTeamMetaId);
      if (!exists) {
        db.prepare(`
          INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, team_id, meta_modelo_item_id, descricao_atividade, periodicidade, quantidade_referencia, meta_mensal, is_total_resumo, ordem)
          VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          newTeamMetaId,
          id,
          tm.team_id,
          tm.meta_modelo_item_id,
          tm.descricao_atividade,
          tm.periodicidade,
          tm.quantidade_referencia,
          tm.meta_mensal,
          tm.is_total_resumo,
          tm.ordem
        );
      }
    }

    // NOTE: NEVER copy production or unfulfilled balance!
    return copiedCount;
  });

  const count = tx();
  recordAudit(req, 'COPIA_CONFIGURACAO', 'COMPETENCIA', id, { origem: source_competencia_id }, { vinculos_copiados: count });
  res.json({ success: true, vinculos_copiados: count, metas_regeradas: regerar });
});

// 3. Cadastros (Contratos, Unidades, Equipes, Cargos, Profissionais)
// 3. Cadastros & Contratos / Convênios
/** Campos do contrato que podem ficar "a confirmar" (não lidos dos documentos); recalculados a cada gravação. */
const CAMPOS_CONFIRMAVEIS = ['valor_global', 'valor_mensal', 'vigencia_inicio', 'vigencia_fim', 'gestor_responsavel'] as const;
function calcularPendentes(c: Record<string, any>): string[] {
  return CAMPOS_CONFIRMAVEIS.filter((k) => c[k] === null || c[k] === undefined || c[k] === '' || c[k] === 0);
}

/** Versões do plano de trabalho do contrato, com itens, metas qualitativas e indicadores. */
function carregarPlano(contratoId: string) {
  const modelos = db.prepare(
    `SELECT * FROM meta_modelos WHERE contrato_id = ? ORDER BY COALESCE(vigencia_inicio, '') ASC, id ASC`
  ).all(contratoId) as any[];
  const metas_qualitativas: any[] = [];
  const indicadores: any[] = [];
  for (const m of modelos) {
    m.itens = db.prepare(`
      SELECT i.*, cg.nome AS cargo_nome, cg.cbo AS cargo_cbo
      FROM meta_modelo_itens i
      LEFT JOIN cargos cg ON cg.id = i.cargo_id
      WHERE i.modelo_id = ?
      ORDER BY i.ordem ASC, i.descricao_atividade ASC
    `).all(m.id);
    metas_qualitativas.push(...db.prepare('SELECT * FROM plano_metas_qualitativas WHERE modelo_id = ? ORDER BY ordem').all(m.id));
    for (const ind of db.prepare('SELECT * FROM plano_indicadores WHERE modelo_id = ? ORDER BY rowid').all(m.id) as any[]) {
      let criterios: string[] = [];
      try { criterios = JSON.parse(ind.criterios || '[]'); } catch { /* texto inválido: sem critérios */ }
      indicadores.push({ ...ind, criterios });
    }
  }
  return { modelos, metas_qualitativas, indicadores };
}

function parsePendentes(valor: unknown): string[] {
  try { const v = JSON.parse(String(valor || '[]')); return Array.isArray(v) ? v : []; } catch { return []; }
}

app.get('/api/contratos', (req, res) => {
  const contracts = db.prepare('SELECT * FROM contracts ORDER BY created_at DESC').all() as any[];
  for (const c of contracts) {
    c.campos_pendentes = parsePendentes(c.campos_pendentes);
    c.lots = db.prepare('SELECT * FROM contract_lots WHERE contract_id = ? ORDER BY numero').all(c.id);
    c.competencias = db.prepare(`
      SELECT comp.*,
        (SELECT COUNT(DISTINCT professional_id) FROM vinculos_mensais WHERE competencia_id = comp.id) as total_profissionais,
        (SELECT COUNT(*) FROM vinculos_mensais WHERE competencia_id = comp.id) as total_vinculos
      FROM competencias comp
      WHERE comp.contrato_id = ?
      ORDER BY comp.ano DESC, comp.mes DESC
    `).all(c.id);
    c.meta_itens = db.prepare(`
      SELECT m.*, cg.nome as cargo_nome
      FROM meta_modelo_itens m
      LEFT JOIN cargos cg ON cg.id = m.cargo_id
      WHERE m.contrato_id = ? OR m.contrato_id IS NULL
      ORDER BY m.ordem ASC, m.descricao_atividade ASC
    `).all(c.id);
    Object.assign(c, carregarPlano(c.id));
    c.termo_referencia = db.prepare('SELECT * FROM contract_termo_referencia WHERE contract_id = ?').get(c.id) || null;
    c.aditivos = db.prepare('SELECT * FROM contract_aditivos WHERE contract_id = ? ORDER BY data_assinatura DESC, created_at DESC').all(c.id);
    c.apostilamentos = db.prepare('SELECT * FROM contract_apostilamentos WHERE contract_id = ? ORDER BY data_emissao DESC, created_at DESC').all(c.id);
  }
  res.json(contracts);
});

app.post('/api/contratos', (req, res) => {
  const {
    id,
    numero_processo,
    titulo,
    tipo,
    entidade,
    cnpj,
    cnes_entidade,
    gestor_responsavel,
    vigencia_inicio,
    vigencia_fim,
    status_vigencia,
    valor_global,
    valor_mensal,
    documento_referencia,
    plano_trabalho,
    lots,
  } = req.body;

  if (!numero_processo || !titulo) {
    return res.status(400).json({ error: 'Número/Processo e Título são obrigatórios.' });
  }
  // Vigência e valores podem ficar em branco (a confirmar); datas, se informadas, devem ser AAAA-MM-DD.
  const dataOk = (d: unknown) => d === undefined || d === null || d === '' || /^\d{4}-\d{2}-\d{2}$/.test(String(d));
  if (!dataOk(vigencia_inicio) || !dataOk(vigencia_fim)) {
    return res.status(400).json({ error: 'Datas de vigência inválidas (use AAAA-MM-DD).' });
  }
  const numOuNulo = (v: unknown) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const pendentes = calcularPendentes({
    valor_global: numOuNulo(valor_global), valor_mensal: numOuNulo(valor_mensal),
    vigencia_inicio: vigencia_inicio || '', vigencia_fim: vigencia_fim || '', gestor_responsavel: gestor_responsavel || null,
  });

  const contractId = id || `contrato-${Date.now()}`;
  const isEditing = !!id;

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO contracts (
        id, numero_processo, titulo, tipo, entidade, cnpj, cnes_entidade, gestor_responsavel,
        vigencia_inicio, vigencia_fim, status_vigencia, valor_global, valor_mensal,
        documento_referencia, plano_trabalho, campos_pendentes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        numero_processo = excluded.numero_processo,
        titulo = excluded.titulo,
        tipo = excluded.tipo,
        entidade = excluded.entidade,
        cnpj = excluded.cnpj,
        cnes_entidade = excluded.cnes_entidade,
        gestor_responsavel = excluded.gestor_responsavel,
        vigencia_inicio = excluded.vigencia_inicio,
        vigencia_fim = excluded.vigencia_fim,
        status_vigencia = excluded.status_vigencia,
        valor_global = excluded.valor_global,
        valor_mensal = excluded.valor_mensal,
        documento_referencia = excluded.documento_referencia,
        plano_trabalho = excluded.plano_trabalho,
        campos_pendentes = excluded.campos_pendentes
    `).run(
      contractId,
      numero_processo,
      titulo,
      tipo || 'contrato_gestao',
      entidade || null,
      cnpj || null,
      cnes_entidade || null,
      gestor_responsavel || null,
      vigencia_inicio || '',
      vigencia_fim || '',
      status_vigencia || 'vigente',
      numOuNulo(valor_global),
      numOuNulo(valor_mensal),
      documento_referencia || null,
      plano_trabalho || null,
      JSON.stringify(pendentes)
    );

    if (Array.isArray(lots) && lots.length > 0) {
      db.prepare('DELETE FROM contract_lots WHERE contract_id = ?').run(contractId);
      for (let i = 0; i < lots.length; i++) {
        const lot = lots[i];
        db.prepare(`
          INSERT INTO contract_lots (id, contract_id, numero, area)
          VALUES (?, ?, ?, ?)
        `).run(`lot-${contractId}-${i + 1}`, contractId, lot.numero || `${i + 1}`, lot.area || 'Geral');
      }
    }
  });

  tx();

  recordAudit(req,
    isEditing ? 'EDICAO_CONTRATO' : 'CRIACAO_CONTRATO',
    'CONTRATO',
    contractId,
    null,
    { titulo, numero_processo, tipo, vigencia_inicio, vigencia_fim }
  );

  res.json({ success: true, id: contractId });
});

app.delete('/api/contratos/:id', (req, res) => {
  const { id } = req.params;
  
  const compsCount = db.prepare('SELECT COUNT(*) as count FROM competencias WHERE contrato_id = ?').get(id) as { count: number };
  if (compsCount.count > 0) {
    return res.status(400).json({
      error: `Não é possível excluir: existem ${compsCount.count} competência(s) mensais vinculadas a este contrato.`
    });
  }

  db.prepare('DELETE FROM contract_lots WHERE contract_id = ?').run(id);
  db.prepare('DELETE FROM meta_modelos WHERE contrato_id = ?').run(id); // itens, qualitativas e indicadores em cascata
  db.prepare('DELETE FROM meta_modelo_itens WHERE contrato_id = ?').run(id);
  db.prepare('DELETE FROM contracts WHERE id = ?').run(id);

  recordAudit(req, 'EXCLUSAO_CONTRATO', 'CONTRATO', id, null, null);
  res.json({ success: true });
});

app.get('/api/contratos/:id/metas', (req, res) => {
  const { id } = req.params;
  const contrato = db.prepare('SELECT campos_pendentes FROM contracts WHERE id = ?').get(id) as any;
  if (!contrato) return res.status(404).json({ error: 'Contrato não encontrado' });
  res.json({ ...carregarPlano(id), campos_pendentes: parsePendentes(contrato.campos_pendentes) });
});

app.post('/api/contratos/:id/metas', (req, res) => {
  const { id } = req.params;
  const {
    modelo_id,
    lote_id,
    servico,
    carga_horaria_ref,
    unidade_medida,
    observacao,
    fonte_pagina,
    cargo_id,
    tipo_equipe,
    codigo_atividade,
    descricao_atividade,
    natureza,
    periodicidade,
    quantidade_referencia,
    ordem,
  } = req.body;

  if (!codigo_atividade || !descricao_atividade) {
    return res.status(400).json({ error: 'Código e Descrição da atividade são obrigatórios.' });
  }
  if (natureza && !['individual', 'equipe', 'servico'].includes(natureza)) {
    return res.status(400).json({ error: 'Natureza inválida.' });
  }

  // Versão do plano: a informada ou, na falta, a mais recente do contrato.
  const modelos = db.prepare(
    `SELECT id FROM meta_modelos WHERE contrato_id = ? ORDER BY COALESCE(vigencia_inicio, '') DESC`
  ).all(id) as any[];
  const modelo = modelo_id ? modelos.find((m) => m.id === modelo_id) : modelos[0];
  if (!modelo) return res.status(400).json({ error: 'Versão do plano de trabalho não encontrada neste contrato.' });
  if (lote_id && !db.prepare('SELECT 1 FROM contract_lots WHERE id = ? AND contract_id = ?').get(lote_id, id)) {
    return res.status(400).json({ error: 'Lote não pertence a este contrato.' });
  }
  const inteiroOuNulo = (v: unknown) => (v === undefined || v === null || v === '' || !Number.isFinite(parseInt(String(v), 10)) ? null : parseInt(String(v), 10));

  const itemId = `meta-${Date.now()}`;
  db.prepare(`
    INSERT INTO meta_modelo_itens (
      id, modelo_id, contrato_id, cargo_id, tipo_equipe, codigo_atividade,
      descricao_atividade, natureza, periodicidade, quantidade_referencia, is_total_resumo, ordem,
      lote_id, servico, carga_horaria_ref, unidade_medida, observacao, fonte_pagina
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    itemId,
    modelo.id,
    id,
    cargo_id || null,
    tipo_equipe || null,
    codigo_atividade,
    descricao_atividade,
    natureza || 'individual',
    periodicidade === 'mensal' ? 'mensal' : 'semanal',
    inteiroOuNulo(quantidade_referencia),
    inteiroOuNulo(ordem) ?? 1,
    lote_id || null,
    servico || null,
    inteiroOuNulo(carga_horaria_ref),
    unidade_medida || null,
    observacao || null,
    fonte_pagina || null
  );

  recordAudit(req, 'CRIACAO_META_PLANO', 'META_PLANO_TRABALHO', itemId, null, {
    contrato_id: id,
    modelo_id: modelo.id,
    codigo: codigo_atividade,
    descricao: descricao_atividade,
    quantidade_referencia,
  });

  res.json({ success: true, id: itemId, modelo_id: modelo.id });
});

app.put('/api/contratos/:id/metas/:metaId', (req, res) => {
  const { id, metaId } = req.params;
  const { descricao_atividade, periodicidade, quantidade_referencia } = req.body;
  if (!descricao_atividade || !String(descricao_atividade).trim()) {
    return res.status(400).json({ error: 'A descrição da atividade é obrigatória.' });
  }
  const atual = db.prepare('SELECT * FROM meta_modelo_itens WHERE id = ?').get(metaId) as any;
  if (!atual) return res.status(404).json({ error: 'Meta do plano não encontrada.' });

  const desc = String(descricao_atividade).trim();
  const per = periodicidade === 'mensal' ? 'mensal' : 'semanal';
  const qtd = quantidade_referencia !== undefined && quantidade_referencia !== null && quantidade_referencia !== ''
    ? parseInt(quantidade_referencia, 10) : null;

  db.transaction(() => {
    db.prepare('UPDATE meta_modelo_itens SET descricao_atividade = ?, periodicidade = ?, quantidade_referencia = ? WHERE id = ?')
      .run(desc, per, Number.isNaN(qtd as number) ? null : qtd, metaId);
    // O quadro lê de vinculo_metas: propaga o novo nome às competências não encerradas.
    db.prepare(`
      UPDATE vinculo_metas SET descricao_atividade = ?
      WHERE meta_modelo_item_id = ?
        AND competencia_id IN (SELECT id FROM competencias WHERE estado != 'encerrada')
    `).run(desc, metaId);
  })();

  recordAudit(req, 'EDICAO_META_PLANO', 'META_PLANO_TRABALHO', metaId,
    { descricao: atual.descricao_atividade, periodicidade: atual.periodicidade, quantidade_referencia: atual.quantidade_referencia },
    { contrato_id: id, descricao: desc, periodicidade: per, quantidade_referencia: qtd });

  res.json({ success: true });
});

app.delete('/api/contratos/:id/metas/:metaId', (req, res) => {
  const { id, metaId } = req.params;
  
  db.prepare('DELETE FROM meta_modelo_itens WHERE id = ?').run(metaId);

  recordAudit(req, 'EXCLUSAO_META_PLANO', 'META_PLANO_TRABALHO', metaId, null, {
    contrato_id: id,
  });

  res.json({ success: true });
});

// Termo de Referência (TR)
app.put('/api/contratos/:id/termo-referencia', (req, res) => {
  const { id } = req.params;
  const {
    numero_tr,
    data_aprovacao,
    responsavel_elaboracao,
    objeto_detalhado,
    justificativa_interesse_publico,
    diretrizes_atendimento,
    criterios_avaliacao,
    matriz_riscos,
    link_documento,
  } = req.body;

  if (!numero_tr) {
    return res.status(400).json({ error: 'O número de identificação do Termo de Referência é obrigatório.' });
  }

  const trId = `tr-${id}`;
  db.prepare(`
    INSERT INTO contract_termo_referencia (
      id, contract_id, numero_tr, data_aprovacao, responsavel_elaboracao,
      objeto_detalhado, justificativa_interesse_publico, diretrizes_atendimento,
      criterios_avaliacao, matriz_riscos, link_documento, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(contract_id) DO UPDATE SET
      numero_tr = excluded.numero_tr,
      data_aprovacao = excluded.data_aprovacao,
      responsavel_elaboracao = excluded.responsavel_elaboracao,
      objeto_detalhado = excluded.objeto_detalhado,
      justificativa_interesse_publico = excluded.justificativa_interesse_publico,
      diretrizes_atendimento = excluded.diretrizes_atendimento,
      criterios_avaliacao = excluded.criterios_avaliacao,
      matriz_riscos = excluded.matriz_riscos,
      link_documento = excluded.link_documento,
      updated_at = CURRENT_TIMESTAMP
  `).run(
    trId,
    id,
    numero_tr,
    data_aprovacao || null,
    responsavel_elaboracao || null,
    objeto_detalhado || null,
    justificativa_interesse_publico || null,
    diretrizes_atendimento || null,
    criterios_avaliacao || null,
    matriz_riscos || null,
    link_documento || null
  );

  recordAudit(req, 'ATUALIZACAO_TR', 'TERMO_REFERENCIA', trId, null, {
    contrato_id: id,
    numero_tr,
  });

  res.json({ success: true, id: trId });
});

// Termos Aditivos
app.post('/api/contratos/:id/aditivos', (req, res) => {
  const { id } = req.params;
  const {
    numero,
    tipo,
    data_assinatura,
    vigencia_inicio,
    vigencia_fim,
    valor_acrescimo,
    valor_supressao,
    novo_valor_global,
    novo_valor_mensal,
    parecer_juridico,
    publicacao_diario,
    objeto_justificativa,
  } = req.body;

  if (!numero || !data_assinatura || !objeto_justificativa) {
    return res.status(400).json({ error: 'Número do Aditivo, Data de Assinatura e Justificativa são obrigatórios.' });
  }

  const aditivoId = `aditivo-${Date.now()}`;

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO contract_aditivos (
        id, contract_id, numero, tipo, data_assinatura, vigencia_inicio, vigencia_fim,
        valor_acrescimo, valor_supressao, novo_valor_global, novo_valor_mensal,
        parecer_juridico, publicacao_diario, objeto_justificativa
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      aditivoId,
      id,
      numero,
      tipo || 'prorrogacao_vigencia',
      data_assinatura,
      vigencia_inicio || null,
      vigencia_fim || null,
      Number(valor_acrescimo) || 0,
      Number(valor_supressao) || 0,
      novo_valor_global ? Number(novo_valor_global) : null,
      novo_valor_mensal ? Number(novo_valor_mensal) : null,
      parecer_juridico || null,
      publicacao_diario || null,
      objeto_justificativa
    );

    // If aditivo prorrogates vigência or updates contract values, reflect on the main contract
    if (vigencia_fim) {
      db.prepare('UPDATE contracts SET vigencia_fim = ? WHERE id = ?').run(vigencia_fim, id);
    }
    if (novo_valor_global) {
      db.prepare('UPDATE contracts SET valor_global = ? WHERE id = ?').run(Number(novo_valor_global), id);
    }
    if (novo_valor_mensal) {
      db.prepare('UPDATE contracts SET valor_mensal = ? WHERE id = ?').run(Number(novo_valor_mensal), id);
    }
  });

  tx();

  recordAudit(req, 'CRIACAO_ADITIVO', 'TERMO_ADITIVO', aditivoId, null, {
    contrato_id: id,
    numero,
    tipo,
    vigencia_fim,
    novo_valor_global,
  });

  res.json({ success: true, id: aditivoId });
});

app.delete('/api/contratos/:id/aditivos/:aditivoId', (req, res) => {
  const { id, aditivoId } = req.params;
  
  db.prepare('DELETE FROM contract_aditivos WHERE id = ?').run(aditivoId);
  recordAudit(req, 'EXCLUSAO_ADITIVO', 'TERMO_ADITIVO', aditivoId, null, { contrato_id: id });
  res.json({ success: true });
});

// Termos de Apostilamento
app.post('/api/contratos/:id/apostilamentos', (req, res) => {
  const { id } = req.params;
  const {
    numero,
    tipo,
    data_emissao,
    indice_reajuste,
    percentual_reajuste,
    impacto_financeiro_mensal,
    dotacao_orcamentaria,
    descricao,
    responsavel_registro,
  } = req.body;

  if (!numero || !data_emissao || !descricao) {
    return res.status(400).json({ error: 'Número do Apostilamento, Data de Emissão e Descrição são obrigatórios.' });
  }

  const apId = `apostila-${Date.now()}`;

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO contract_apostilamentos (
        id, contract_id, numero, tipo, data_emissao, indice_reajuste,
        percentual_reajuste, impacto_financeiro_mensal, dotacao_orcamentaria,
        descricao, responsavel_registro
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      apId,
      id,
      numero,
      tipo || 'reajuste_indice',
      data_emissao,
      indice_reajuste || null,
      percentual_reajuste ? Number(percentual_reajuste) : null,
      Number(impacto_financeiro_mensal) || 0,
      dotacao_orcamentaria || null,
      descricao,
      responsavel_registro || null
    );

    // If reajuste has monthly financial impact, update contract valor_mensal
    if (impacto_financeiro_mensal && Number(impacto_financeiro_mensal) > 0) {
      db.prepare(`
        UPDATE contracts
        SET valor_mensal = valor_mensal + ?
        WHERE id = ?
      `).run(Number(impacto_financeiro_mensal), id);
    }
  });

  tx();

  recordAudit(req, 'CRIACAO_APOSTILAMENTO', 'TERMO_APOSTILAMENTO', apId, null, {
    contrato_id: id,
    numero,
    tipo,
    impacto_financeiro_mensal,
  });

  res.json({ success: true, id: apId });
});

app.delete('/api/contratos/:id/apostilamentos/:apostilamentoId', (req, res) => {
  const { id, apostilamentoId } = req.params;
  
  db.prepare('DELETE FROM contract_apostilamentos WHERE id = ?').run(apostilamentoId);
  recordAudit(req, 'EXCLUSAO_APOSTILAMENTO', 'TERMO_APOSTILAMENTO', apostilamentoId, null, { contrato_id: id });
  res.json({ success: true });
});

app.get('/api/unidades', (req, res) => {
  const units = db.prepare(`
    SELECT u.*, cl.numero as lote_numero, cl.area as lote_area
    FROM units u
    JOIN contract_lots cl ON cl.id = u.lote_id
    ORDER BY u.nome
  `).all();
  res.json(units);
});

app.post('/api/unidades', (req, res) => {
  const { id, nome, cnes, tipo_servico, situacao, lote_id, servico_plano } = req.body;
  if (!nome || !lote_id) return res.status(400).json({ error: 'Nome e lote são obrigatórios' });
  if (!db.prepare('SELECT id FROM contract_lots WHERE id = ?').get(lote_id)) {
    return res.status(400).json({ error: 'Lote contratual não encontrado' });
  }

  const cleanCnes = cnes ? String(cnes).trim().padStart(7, '0').slice(-7) : null;
  const unitId = id || `unit-${Date.now()}`;

  db.prepare(`
    INSERT INTO units (id, nome, cnes, tipo_servico, situacao, lote_id, servico_plano)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      nome = excluded.nome,
      cnes = excluded.cnes,
      tipo_servico = excluded.tipo_servico,
      situacao = excluded.situacao,
      lote_id = excluded.lote_id,
      servico_plano = excluded.servico_plano
  `).run(unitId, nome, cleanCnes, tipo_servico || 'Atenção Básica', situacao || 'ativo', lote_id, servico_plano || null);

  recordAudit(req, id ? 'EDICAO' : 'CRIACAO', 'UNIDADE', unitId, null, { nome, cnes: cleanCnes });
  res.json({ success: true, id: unitId });
});

app.get('/api/equipes', (req, res) => {
  const teams = db.prepare(`
    SELECT t.*, u.nome as unidade_nome
    FROM teams t
    JOIN units u ON u.id = t.unit_id
    ORDER BY u.nome, t.nome
  `).all();
  res.json(teams);
});

app.post('/api/equipes', (req, res) => {
  const { id, unit_id, nome, codigo_local, ine, tipo } = req.body;
  if (!nome || !unit_id) return res.status(400).json({ error: 'Nome e unidade são obrigatórios' });
  if (!db.prepare('SELECT id FROM units WHERE id = ?').get(unit_id)) {
    return res.status(400).json({ error: 'Unidade não encontrada' });
  }
  if (id) {
    const atual = db.prepare('SELECT unit_id FROM teams WHERE id = ?').get(id) as any;
    const comVinculos = (db.prepare('SELECT COUNT(*) as n FROM vinculos_mensais WHERE team_id = ?').get(id) as any).n;
    if (atual && atual.unit_id !== unit_id && comVinculos > 0) {
      return res.status(409).json({ error: `Esta equipe tem ${comVinculos} vínculo(s); mover para outra unidade deixaria os vínculos inconsistentes. Remova ou edite os vínculos antes.` });
    }
  }

  const cleanIne = ine ? String(ine).trim().padStart(10, '0').slice(-10) : null;
  const teamId = id || `team-${Date.now()}`;

  db.prepare(`
    INSERT INTO teams (id, unit_id, nome, codigo_local, ine, tipo)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      unit_id = excluded.unit_id,
      nome = excluded.nome,
      codigo_local = excluded.codigo_local,
      ine = excluded.ine,
      tipo = excluded.tipo
  `).run(teamId, unit_id, nome, codigo_local || null, cleanIne, tipo || 'ESF');

  recordAudit(req, id ? 'EDICAO' : 'CRIACAO', 'EQUIPE', teamId, null, { nome, ine: cleanIne });
  res.json({ success: true, id: teamId });
});

app.get('/api/cargos', (req, res) => {
  const cargos = db.prepare('SELECT * FROM cargos ORDER BY nome').all();
  res.json(cargos);
});

app.get('/api/profissionais', (req, res) => {
  const profs = db.prepare(`
    SELECT p.*,
      (SELECT COUNT(*) FROM vinculos_mensais WHERE professional_id = p.id) as vinculos_count,
      (SELECT COUNT(*) FROM profissional_enquadramentos WHERE professional_id = p.id) as enquadramentos_count
    FROM professionals p
    ORDER BY p.nome_completo
  `).all();
  res.json(profs);
});

app.post('/api/profissionais', (req, res) => {
  const { id, nome_completo, situacao } = req.body;
  if (!nome_completo || !nome_completo.trim()) return res.status(400).json({ error: 'Nome completo é obrigatório' });

  const profId = id || `prof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  db.prepare(`
    INSERT INTO professionals (id, nome_completo, situacao)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      nome_completo = excluded.nome_completo,
      situacao = excluded.situacao
  `).run(profId, nome_completo.trim(), situacao === 'inativo' ? 'inativo' : 'ativo');

  recordAudit(req, id ? 'EDICAO' : 'CRIACAO', 'PROFISSIONAL', profId, null, { nome_completo });
  res.json({ success: true, id: profId });
});

// Vinculos Mensais (Lotações de profissionais em Unidade, Equipe e Cargo)
app.get('/api/vinculos', (req, res) => {
  const { competencia_id, professional_id } = req.query;
  let q = `
    SELECT v.*,
      p.nome_completo as professional_nome,
      u.nome as unit_nome,
      t.nome as team_nome,
      c.nome as cargo_nome,
      c.cbo as cargo_cbo,
      c.is_acs as cargo_is_acs,
      ap.populacao as acs_populacao,
      comp.nome as competencia_nome,
      comp.estado as competencia_estado
    FROM vinculos_mensais v
    JOIN professionals p ON p.id = v.professional_id
    JOIN units u ON u.id = v.unit_id
    LEFT JOIN teams t ON t.id = v.team_id
    JOIN cargos c ON c.id = v.cargo_id
    LEFT JOIN acs_populacao ap ON ap.vinculo_id = v.id
    JOIN competencias comp ON comp.id = v.competencia_id
    WHERE 1=1
  `;
  const params: any[] = [];
  if (competencia_id) {
    q += ` AND v.competencia_id = ?`;
    params.push(competencia_id);
  }
  if (professional_id) {
    q += ` AND v.professional_id = ?`;
    params.push(professional_id);
  }
  q += ` ORDER BY v.competencia_id DESC, u.nome, p.nome_completo`;
  const rows = db.prepare(q).all(...params);
  res.json(rows);
});

app.post('/api/vinculos', (req, res) => {
  const {
    competencia_id,
    professional_id,
    unit_id,
    team_id,
    cargo_id,
    carga_horaria,
    acs_populacao,
  } = req.body;

  if (!competencia_id || !professional_id || !unit_id || !cargo_id) {
    return res.status(400).json({ error: 'Competência, profissional, unidade e cargo são obrigatórios' });
  }

  const comp = db.prepare('SELECT * FROM competencias WHERE id = ?').get(competencia_id) as any;
  if (!comp) return res.status(404).json({ error: 'Competência não encontrada' });
  if (comp.estado === 'encerrada') {
    return res.status(403).json({ error: 'Não é possível vincular profissionais em uma competência encerrada' });
  }

  const prof = db.prepare('SELECT * FROM professionals WHERE id = ?').get(professional_id) as any;
  if (!prof) return res.status(404).json({ error: 'Profissional não encontrado' });

  const unit = db.prepare('SELECT * FROM units WHERE id = ?').get(unit_id) as any;
  const cargo = db.prepare('SELECT * FROM cargos WHERE id = ?').get(cargo_id) as any;
  if (!unit) return res.status(404).json({ error: 'Unidade não encontrada' });
  if (!cargo) return res.status(404).json({ error: 'Cargo não encontrado' });
  if (team_id) {
    const team = db.prepare('SELECT unit_id FROM teams WHERE id = ?').get(team_id) as any;
    if (!team || team.unit_id !== unit_id) return res.status(400).json({ error: 'A equipe selecionada não pertence à unidade' });
  }

  const vinculoId = `vinc-${professional_id}-${unit_id}-${Date.now().toString(36)}`;
  const ch = carga_horaria ? Math.max(1, parseInt(carga_horaria, 10)) : 40;

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, team_id, cargo_id, carga_horaria)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(vinculoId, competencia_id, professional_id, unit_id, team_id || null, cargo_id, ch);

    // If ACS, insert ACS population
    if (isCargoAcs(cargo?.cbo)) {
      const cleanPop = limparPopulacao(acs_populacao);
      db.prepare(`
        INSERT INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by)
        VALUES (?, ?, ?, ?, ?)
      `).run(`pop-${vinculoId}`, vinculoId, competencia_id, cleanPop, req.user!.nome);
    }

    gerarMetasDoVinculo(vinculoId, competencia_id, cargo_id);
  });

  tx();

  recordAudit(req,
    'CRIACAO_VINCULO',
    'VINCULO_MENSAL',
    vinculoId,
    null,
    { profissional: prof.nome_completo, unidade: unit?.nome, cargo: cargo?.nome, competencia: comp.nome }
  );

  res.json({ success: true, id: vinculoId });
});

app.delete('/api/vinculos/:id', (req, res) => {
  const { id } = req.params;
  
  const vinculo = db.prepare(`
    SELECT v.*, p.nome_completo as professional_nome, comp.estado as comp_estado
    FROM vinculos_mensais v
    JOIN professionals p ON p.id = v.professional_id
    JOIN competencias comp ON comp.id = v.competencia_id
    WHERE v.id = ?
  `).get(id) as any;

  if (!vinculo) return res.status(404).json({ error: 'Vínculo não encontrado' });
  if (vinculo.comp_estado === 'encerrada') {
    return res.status(403).json({ error: 'Não é possível remover vínculos de competência encerrada' });
  }

  db.prepare('DELETE FROM vinculos_mensais WHERE id = ?').run(id);

  recordAudit(req,
    'EXCLUSAO_VINCULO',
    'VINCULO_MENSAL',
    id,
    { profissional: vinculo.professional_nome, unidade_id: vinculo.unit_id },
    null,
    'Remoção de vínculo mensal da competência'
  );

  res.json({ success: true });
});

// 4. Acompanhamento Grid Dataset
// The core hierarchical query: Competência -> Contrato/Lote -> Unidade -> Cargo -> Profissional -> Atividades
app.get('/api/competencias/:id/quadro', (req, res) => {
  const { id } = req.params;
  const { unidade_id, lote_id, cargo_id, equipe_id, search } = req.query;

  const comp = db.prepare(`
    SELECT c.*, co.titulo as contrato_titulo, co.numero_processo as contrato_processo
    FROM competencias c
    JOIN contracts co ON co.id = c.contrato_id
    WHERE c.id = ?
  `).get(id) as any;

  if (!comp) return res.status(404).json({ error: 'Competência não encontrada' });

  // Sistema aberto para uso interno: todos os usuários podem visualizar todas as unidades
  let unitsQuery = `
    SELECT u.*, cl.numero as lote_numero, cl.area as lote_area
    FROM units u
    JOIN contract_lots cl ON cl.id = u.lote_id
    WHERE u.situacao = 'ativo'
  `;
  const unitParams: any[] = [];
  if (lote_id) {
    unitsQuery += ` AND u.lote_id = ?`;
    unitParams.push(lote_id);
  }
  if (unidade_id) {
    unitsQuery += ` AND u.id = ?`;
    unitParams.push(unidade_id);
  }
  unitsQuery += ` ORDER BY u.nome`;
  const units = db.prepare(unitsQuery).all(...unitParams) as any[];

  // For each unit, query teams, team goals, and vinculos
  const resultUnits = [];

  for (const unit of units) {
    // Vinculos in this unit for this competência
    let vincQuery = `
      SELECT v.*,
        p.nome_completo as professional_nome,
        p.situacao as professional_situacao,
        c.nome as cargo_nome,
        c.cbo as cargo_cbo,
        c.is_acs as cargo_is_acs,
        t.nome as equipe_nome,
        t.ine as equipe_ine,
        t.tipo as equipe_tipo,
        ap.populacao as acs_populacao
      FROM vinculos_mensais v
      JOIN professionals p ON p.id = v.professional_id
      JOIN cargos c ON c.id = v.cargo_id
      LEFT JOIN teams t ON t.id = v.team_id
      LEFT JOIN acs_populacao ap ON ap.vinculo_id = v.id
      WHERE v.competencia_id = ? AND v.unit_id = ?
    `;
    const vincParams: any[] = [id, unit.id];

    if (cargo_id) {
      vincQuery += ` AND v.cargo_id = ?`;
      vincParams.push(cargo_id);
    }
    if (equipe_id) {
      vincQuery += ` AND v.team_id = ?`;
      vincParams.push(equipe_id);
    }
    if (search) {
      vincQuery += ` AND (p.nome_completo LIKE ? OR c.nome LIKE ? OR t.nome LIKE ?)`;
      vincParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    vincQuery += ` ORDER BY c.is_acs DESC, c.nome, p.nome_completo`;
    const vinculos = db.prepare(vincQuery).all(...vincParams) as any[];

    // Group vinculos by cargo
    const cargosMap: Record<string, any> = {};

    for (const v of vinculos) {
      if (!cargosMap[v.cargo_id]) {
        cargosMap[v.cargo_id] = {
          cargo_id: v.cargo_id,
          cargo_nome: v.cargo_nome,
          cargo_cbo: v.cargo_cbo,
          is_acs: v.cargo_is_acs === 1,
          profissionais: [],
        };
      }

      // Query metas for this vinculo
      const metas = db.prepare(`
        SELECT vm.*,
          (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 1) as prod_s1,
          (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 2) as prod_s2,
          (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 3) as prod_s3,
          (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 4) as prod_s4
        FROM vinculo_metas vm
        WHERE vm.vinculo_id = ?
        ORDER BY vm.ordem, vm.id
      `).all(v.id) as any[];

      // Compute redistribution projections for each activity
      const calculatedMetas = metas.map((m) => {
        const proj = calculateRedistribution({
          metaMensal: m.meta_mensal,
          producaoS1: m.prod_s1,
          producaoS2: m.prod_s2,
          producaoS3: m.prod_s3,
          producaoS4: m.prod_s4,
        });
        return {
          ...m,
          ...proj,
        };
      });

      cargosMap[v.cargo_id].profissionais.push({
        vinculo_id: v.id,
        professional_id: v.professional_id,
        nome_completo: v.professional_nome,
        equipe_id: v.team_id,
        equipe_nome: v.equipe_nome,
        equipe_ine: v.equipe_ine,
        carga_horaria: v.carga_horaria,
        version: v.version,
        is_acs: v.cargo_is_acs === 1,
        acs_populacao: v.acs_populacao, // null, 0, or positive number
        atividades: calculatedMetas,
      });
    }

    // Query team goals for teams in this unit (registered ONCE per team)
    const teamGoals = db.prepare(`
      SELECT vm.*, t.nome as equipe_nome, t.ine as equipe_ine, t.tipo as equipe_tipo,
        (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 1) as prod_s1,
        (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 2) as prod_s2,
        (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 3) as prod_s3,
        (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 4) as prod_s4
      FROM vinculo_metas vm
      JOIN teams t ON t.id = vm.team_id
      WHERE vm.competencia_id = ? AND t.unit_id = ? AND vm.team_id IS NOT NULL
      ORDER BY t.nome, vm.ordem
    `).all(id, unit.id) as any[];

    const calculatedTeamGoals = teamGoals.map((tm) => {
      const proj = calculateRedistribution({
        metaMensal: tm.meta_mensal,
        producaoS1: tm.prod_s1,
        producaoS2: tm.prod_s2,
        producaoS3: tm.prod_s3,
        producaoS4: tm.prod_s4,
      });
      return {
        ...tm,
        ...proj,
      };
    });

    // Only include unit if it has vinculos, team goals, or was explicitly searched
    const cargoEntries = Object.values(cargosMap);
    if (cargoEntries.length > 0 || calculatedTeamGoals.length > 0 || unidade_id) {
      resultUnits.push({
        ...unit,
        cargos: cargoEntries,
        metas_equipe: calculatedTeamGoals,
      });
    }
  }

  res.json({
    competencia: comp,
    unidades: resultUnits,
  });
});

// 5. Batch Production Save / Update (with optimistic concurrency check)
app.post('/api/producao/batch', (req, res) => {
  const { competencia_id, updates } = req.body;

  if (!competencia_id || !Array.isArray(updates) || updates.length === 0) {
    return res.status(400).json({ error: 'Parâmetros inválidos' });
  }

  const comp = db.prepare('SELECT estado FROM competencias WHERE id = ?').get(competencia_id) as any;
  if (!comp) return res.status(404).json({ error: 'Competência não encontrada' });
  if (comp.estado === 'encerrada') {
    return res.status(403).json({ error: 'A competência está encerrada. Lançamentos bloqueados para alteração.' });
  }

  const tx = db.transaction(() => {
    const results = [];
    for (const item of updates) {
      const { vinculo_meta_id, semana, quantidade } = item;
      const cleanQtd = quantidade === null || quantidade === undefined || quantidade === ''
        ? null
        : Math.max(0, parseInt(quantidade, 10));

      const existing = db.prepare(`
        SELECT id, quantidade FROM producoes_semanais WHERE vinculo_meta_id = ? AND semana = ?
      `).get(vinculo_meta_id, semana) as any;

      const prodId = existing?.id || `prod-${vinculo_meta_id}-s${semana}`;

      if (cleanQtd === null) {
        // If set to null, delete or set to null
        db.prepare(`
          INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by, updated_at)
          VALUES (?, ?, ?, ?, NULL, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(vinculo_meta_id, semana) DO UPDATE SET
            quantidade = NULL,
            updated_by = excluded.updated_by,
            updated_at = CURRENT_TIMESTAMP
        `).run(prodId, competencia_id, vinculo_meta_id, semana, req.user!.nome);
      } else {
        db.prepare(`
          INSERT INTO producoes_semanais (id, competencia_id, vinculo_meta_id, semana, quantidade, updated_by, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(vinculo_meta_id, semana) DO UPDATE SET
            quantidade = excluded.quantidade,
            updated_by = excluded.updated_by,
            updated_at = CURRENT_TIMESTAMP
        `).run(prodId, competencia_id, vinculo_meta_id, semana, cleanQtd, req.user!.nome);
      }

      if (existing?.quantidade !== cleanQtd) {
        recordAudit(req,
          'LANCAMENTO_PRODUCAO',
          'PRODUCAO_SEMANAL',
          `${vinculo_meta_id}_S${semana}`,
          existing?.quantidade ?? null,
          cleanQtd
        );
      }
      results.push({ vinculo_meta_id, semana, quantidade: cleanQtd });
    }
    return results;
  });

  const updatedItems = tx();
  res.json({ success: true, count: updatedItems.length });
});

// 6. ACS População Save / Update
app.post('/api/acs/populacao', (req, res) => {
  const { vinculo_id, competencia_id, populacao } = req.body;
  if (!vinculo_id || !competencia_id) {
    return res.status(400).json({ error: 'Vínculo e competência são obrigatórios' });
  }

  const comp = db.prepare('SELECT estado FROM competencias WHERE id = ?').get(competencia_id) as any;
  if (comp?.estado === 'encerrada') {
    return res.status(403).json({ error: 'Competência encerrada. Edição não permitida.' });
  }

  const vinc = db.prepare(`
    SELECT c.cbo FROM vinculos_mensais v JOIN cargos c ON c.id = v.cargo_id WHERE v.id = ?
  `).get(vinculo_id) as any;
  if (!vinc) return res.status(404).json({ error: 'Vínculo não encontrado' });
  if (!isCargoAcs(vinc.cbo)) {
    return res.status(400).json({ error: 'População vinculada só se aplica a Agentes Comunitários de Saúde (CBO 515105).' });
  }

  const cleanPop = limparPopulacao(populacao);

  const existing = db.prepare('SELECT populacao FROM acs_populacao WHERE vinculo_id = ?').get(vinculo_id) as any;

  db.prepare(`
    INSERT INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by, updated_at)
    VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(vinculo_id) DO UPDATE SET
      populacao = excluded.populacao,
      updated_by = excluded.updated_by,
      updated_at = CURRENT_TIMESTAMP
  `).run(`pop-${vinculo_id}`, vinculo_id, competencia_id, cleanPop, req.user!.nome);

  recordAudit(req, 'ATUALIZACAO_POPULACAO_ACS', 'ACS_POPULACAO', vinculo_id, existing?.populacao ?? null, cleanPop);
  res.json({ success: true, populacao: cleanPop });
});

// 7. Ajustar Meta Mensal (Authorized manual override)
app.put('/api/vinculos/meta', (req, res) => {
  const { vinculo_meta_id, nova_meta, motivo } = req.body;
  if (!vinculo_meta_id || nova_meta === undefined || !motivo) {
    return res.status(400).json({ error: 'Meta e justificativa do ajuste são obrigatórias' });
  }

  const meta = db.prepare('SELECT * FROM vinculo_metas WHERE id = ?').get(vinculo_meta_id) as any;
  if (!meta) return res.status(404).json({ error: 'Meta de atividade não encontrada' });

  const cleanMeta = Math.max(0, parseInt(nova_meta, 10));

  db.prepare(`
    UPDATE vinculo_metas
    SET meta_mensal = ?, meta_mensal_ajustada_motivo = ?
    WHERE id = ?
  `).run(cleanMeta, motivo, vinculo_meta_id);

  recordAudit(req, 'AJUSTE_META_MENSAL', 'VINCULO_META', vinculo_meta_id, meta.meta_mensal, cleanMeta, motivo);
  res.json({ success: true, meta_mensal: cleanMeta });
});

// 8. Management Dashboard Consolidated Stats
app.get('/api/dashboard/stats', (req, res) => {
  const { competencia_id } = req.query;
  const compId = (competencia_id as string) || '2026-01';

  // Distinct professionals vs active bindings
  const profStats = db.prepare(`
    SELECT
      COUNT(DISTINCT professional_id) as total_profissionais_distintos,
      COUNT(id) as total_vinculos_ativos
    FROM vinculos_mensais
    WHERE competencia_id = ?
  `).get(compId) as any;

  // Goals stats: count achieved (cumprimento >= 100%), pending (< 100%), without target
  const allMetas = db.prepare(`
    SELECT vm.*,
      (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 1) as prod_s1,
      (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 2) as prod_s2,
      (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 3) as prod_s3,
      (SELECT quantidade FROM producoes_semanais WHERE vinculo_meta_id = vm.id AND semana = 4) as prod_s4
    FROM vinculo_metas vm
    WHERE vm.competencia_id = ? AND vm.is_total_resumo = 0
  `).all(compId) as any[];

  let metasComQuota = 0;
  let metasAtingidas = 0;
  let metasEmAndamento = 0;
  let metasSemQuota = 0;
  let totalProduzidoConsolidado = 0;
  let totalFaltaCumprirConsolidado = 0;
  let totalLancamentosPendentes = 0; // Weeks with no production reported yet

  for (const m of allMetas) {
    const resProj = calculateRedistribution({
      metaMensal: m.meta_mensal,
      producaoS1: m.prod_s1,
      producaoS2: m.prod_s2,
      producaoS3: m.prod_s3,
      producaoS4: m.prod_s4,
    });

    if (m.meta_mensal > 0) {
      metasComQuota++;
      if (resProj.faltaCumprir === 0) {
        metasAtingidas++;
      } else {
        metasEmAndamento++;
      }
      totalProduzidoConsolidado += resProj.producaoMensal;
      totalFaltaCumprirConsolidado += resProj.faltaCumprir;
    } else {
      metasSemQuota++;
    }

    // Pending entries check (weeks without informed values)
    const prods = [m.prod_s1, m.prod_s2, m.prod_s3, m.prod_s4];
    for (const p of prods) {
      if (p === null || p === undefined) {
        totalLancamentosPendentes++;
      }
    }
  }

  // Comparable production breakdown by activity description
  const atividadeBreakdown = db.prepare(`
    SELECT vm.descricao_atividade,
      COUNT(DISTINCT vm.id) as total_profissionais_com_atividade,
      SUM(vm.meta_mensal) as meta_total_mensal
    FROM vinculo_metas vm
    WHERE vm.competencia_id = ? AND vm.is_total_resumo = 0
    GROUP BY vm.descricao_atividade
    ORDER BY meta_total_mensal DESC
  `).all(compId) as any[];

  res.json({
    profissionais_distintos: profStats?.total_profissionais_distintos || 0,
    vinculos_ativos: profStats?.total_vinculos_ativos || 0,
    metas_com_quota: metasComQuota,
    metas_atingidas: metasAtingidas,
    metas_em_andamento: metasEmAndamento,
    metas_sem_quota: metasSemQuota,
    taxa_atingimento: metasComQuota > 0 ? Math.round((metasAtingidas / metasComQuota) * 100) : 0,
    total_lancamentos_pendentes: totalLancamentosPendentes,
    total_produzido: totalProduzidoConsolidado,
    total_falta_cumprir: totalFaltaCumprirConsolidado,
    atividades: atividadeBreakdown,
  });
});

// 10. Export XLSX
// Cadastros: cargos, edição de vínculos, exclusão em cascata e enquadramentos.
// Registrado depois das rotas acima para que /api/vinculos/meta não seja capturado por /api/vinculos/:id.
registerCadastrosRoutes(app);
registerExportRoutes(app);
registerVisaoGeralRoutes(app);

// ==========================================
// STATIC ASSETS & VITE DEV SERVER INTEGRATION
// ==========================================
const isProduction = process.env.NODE_ENV === 'production';
const PORT = 3000;

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
