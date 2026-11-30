import crypto from 'crypto';
import type { Express, Response } from 'express';
import { db } from './db';
import { recordAudit } from './routes-auth';
import { diffMetasDoVinculo, gerarMetasDoVinculo, limparPopulacao, metasDoCargo, previaMetasDoVinculo } from './vinculos';
import { isCargoAcs } from '../domain/acs';
import { TIPOS_EQUIPE } from '../domain/equipes';
import { validarEquipeDoVinculo } from './equipes';
import { validarEnquadramento } from '../domain/enquadramento';

type Tipo = 'unidade' | 'equipe' | 'cargo' | 'profissional';
const TIPOS: Tipo[] = ['unidade', 'equipe', 'cargo', 'profissional'];
const ENTIDADE: Record<Tipo, string> = { unidade: 'UNIDADE', equipe: 'EQUIPE', cargo: 'CARGO', profissional: 'PROFISSIONAL' };

interface Impacto {
  nome: string;
  vinculos: number;
  metas: number;
  producoes: number;
  populacoes: number;
  enquadramentos: number;
  itens_plano: number;
  competencias_encerradas: { id: string; nome: string }[];
  bloqueado: boolean;
  motivo: string | null;
}

const n = (sql: string, ...p: unknown[]) => (db.prepare(sql).get(...p) as any).n as number;

function registro(tipo: Tipo, id: string): { nome: string } | null {
  const q: Record<Tipo, string> = {
    unidade: 'SELECT nome FROM units WHERE id = ?',
    equipe: 'SELECT nome FROM teams WHERE id = ?',
    cargo: 'SELECT nome FROM cargos WHERE id = ?',
    profissional: 'SELECT nome_completo AS nome FROM professionals WHERE id = ?',
  };
  return (db.prepare(q[tipo]).get(id) as any) ?? null;
}

export function calcularImpacto(tipo: Tipo, id: string): Impacto | null {
  const reg = registro(tipo, id);
  if (!reg) return null;
  const r: Impacto = {
    nome: reg.nome, vinculos: 0, metas: 0, producoes: 0, populacoes: 0,
    enquadramentos: 0, itens_plano: 0, competencias_encerradas: [], bloqueado: false, motivo: null,
  };
  let encerradas: any[] = [];

  if (tipo === 'unidade') {
    r.vinculos = n('SELECT COUNT(*) n FROM vinculos_mensais WHERE unit_id = ?', id);
    r.metas = n('SELECT COUNT(*) n FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE unit_id = ?)', id);
    r.producoes = n(`SELECT COUNT(*) n FROM producoes_semanais WHERE vinculo_meta_id IN (
        SELECT id FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE unit_id = ?))`, id);
    r.populacoes = n('SELECT COUNT(*) n FROM acs_populacao WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE unit_id = ?)', id);
    encerradas = db.prepare(`SELECT DISTINCT c.id, c.nome FROM competencias c WHERE c.estado = 'encerrada'
        AND c.id IN (SELECT competencia_id FROM vinculos_mensais WHERE unit_id = ?)`).all(id);
  } else if (tipo === 'equipe') {
    // Excluir a equipe NÃO apaga vínculos nem produção: os membros voltam para "Geral da unidade".
    r.vinculos = n('SELECT COUNT(*) n FROM vinculos_mensais WHERE team_id = ?', id);
    encerradas = db.prepare(`SELECT DISTINCT c.id, c.nome FROM competencias c WHERE c.estado = 'encerrada'
        AND c.id IN (SELECT competencia_id FROM vinculos_mensais WHERE team_id = ?)`).all(id);
  } else if (tipo === 'cargo') {
    r.vinculos = n('SELECT COUNT(*) n FROM vinculos_mensais WHERE cargo_id = ?', id);
    r.itens_plano = n('SELECT COUNT(*) n FROM meta_modelo_itens WHERE cargo_id = ?', id);
    r.metas = n(`SELECT COUNT(*) n FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE cargo_id = ?)
                 OR meta_modelo_item_id IN (SELECT id FROM meta_modelo_itens WHERE cargo_id = ?)`, id, id);
    r.producoes = n(`SELECT COUNT(*) n FROM producoes_semanais WHERE vinculo_meta_id IN (
        SELECT id FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE cargo_id = ?)
        OR meta_modelo_item_id IN (SELECT id FROM meta_modelo_itens WHERE cargo_id = ?))`, id, id);
    r.populacoes = n('SELECT COUNT(*) n FROM acs_populacao WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE cargo_id = ?)', id);
    encerradas = db.prepare(`SELECT DISTINCT c.id, c.nome FROM competencias c WHERE c.estado = 'encerrada' AND (
        c.id IN (SELECT competencia_id FROM vinculos_mensais WHERE cargo_id = ?)
        OR c.id IN (SELECT competencia_id FROM vinculo_metas WHERE meta_modelo_item_id IN (SELECT id FROM meta_modelo_itens WHERE cargo_id = ?)))`).all(id, id);
  } else {
    r.vinculos = n('SELECT COUNT(*) n FROM vinculos_mensais WHERE professional_id = ?', id);
    r.enquadramentos = n('SELECT COUNT(*) n FROM profissional_enquadramentos WHERE professional_id = ?', id);
    r.metas = n('SELECT COUNT(*) n FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE professional_id = ?)', id);
    r.producoes = n(`SELECT COUNT(*) n FROM producoes_semanais WHERE vinculo_meta_id IN (
        SELECT id FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE professional_id = ?))`, id);
    r.populacoes = n('SELECT COUNT(*) n FROM acs_populacao WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE professional_id = ?)', id);
    encerradas = db.prepare(`SELECT DISTINCT c.id, c.nome FROM competencias c WHERE c.estado = 'encerrada'
        AND c.id IN (SELECT competencia_id FROM vinculos_mensais WHERE professional_id = ?)`).all(id);
  }

  r.competencias_encerradas = encerradas as any;
  if (encerradas.length) {
    r.bloqueado = true;
    r.motivo = `Há dados em competência encerrada (${encerradas.map((c: any) => c.nome).join(', ')}). Competências encerradas não podem ser alteradas.`;
  }
  return r;
}

function excluir(tipo: Tipo, id: string) {
  const apagarVinculos = (where: string, ...p: unknown[]) => {
    db.prepare(`DELETE FROM vinculos_mensais WHERE ${where}`).run(...p); // metas, produção e população caem por cascade
  };
  if (tipo === 'unidade') {
    apagarVinculos('unit_id = ?', id);
    db.prepare('DELETE FROM teams WHERE unit_id = ?').run(id);
    db.prepare('DELETE FROM units WHERE id = ?').run(id);
  } else if (tipo === 'equipe') {
    db.prepare('UPDATE vinculos_mensais SET team_id = NULL, version = version + 1 WHERE team_id = ?').run(id);
    db.prepare('DELETE FROM teams WHERE id = ?').run(id);
  } else if (tipo === 'cargo') {
    apagarVinculos('cargo_id = ?', id);
    db.prepare('DELETE FROM vinculo_metas WHERE meta_modelo_item_id IN (SELECT id FROM meta_modelo_itens WHERE cargo_id = ?)').run(id);
    db.prepare('DELETE FROM vinculo_metas WHERE meta_avulsa_id IN (SELECT id FROM metas_avulsas WHERE cargo_id = ?)').run(id);
    db.prepare('DELETE FROM metas_avulsas WHERE cargo_id = ?').run(id);
    db.prepare('DELETE FROM cargo_metas WHERE cargo_id = ?').run(id);
    db.prepare('DELETE FROM meta_modelo_itens WHERE cargo_id = ?').run(id);
    db.prepare('DELETE FROM cargos WHERE id = ?').run(id);
  } else {
    apagarVinculos('professional_id = ?', id);
    db.prepare('DELETE FROM professionals WHERE id = ?').run(id); // enquadramentos caem por cascade
  }
}

const novoId = (prefixo: string) => `${prefixo}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
const texto = (v: unknown) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());

function instrumentosDoContrato(contractId: string) {
  const c = db.prepare('SELECT id FROM contracts WHERE id = ?').get(contractId);
  if (!c) return null;
  const tr = db.prepare('SELECT id FROM contract_termo_referencia WHERE contract_id = ?').get(contractId) as any;
  return {
    termo_referencia_id: tr?.id ?? null,
    aditivo_ids: (db.prepare('SELECT id FROM contract_aditivos WHERE contract_id = ?').all(contractId) as any[]).map((x) => x.id),
    apostilamento_ids: (db.prepare('SELECT id FROM contract_apostilamentos WHERE contract_id = ?').all(contractId) as any[]).map((x) => x.id),
  };
}

const ENQ_SELECT = `
  SELECT e.*, c.titulo AS contrato_titulo, tr.numero_tr AS tr_numero,
         ad.numero AS aditivo_numero, ad.tipo AS aditivo_tipo, ap.numero AS apostilamento_numero, ap.tipo AS apostilamento_tipo
  FROM profissional_enquadramentos e
  JOIN contracts c ON c.id = e.contract_id
  LEFT JOIN contract_termo_referencia tr ON tr.id = e.termo_referencia_id
  LEFT JOIN contract_aditivos ad ON ad.id = e.aditivo_id
  LEFT JOIN contract_apostilamentos ap ON ap.id = e.apostilamento_id`;

export function registerCadastrosRoutes(app: Express) {
  // ---------- Impacto e exclusão em cascata ----------
  const tipoValido = (t: string, res: Response): t is Tipo => {
    if (!TIPOS.includes(t as Tipo)) { res.status(404).json({ error: 'Tipo de cadastro inválido' }); return false; }
    return true;
  };

  app.get('/api/cadastros/:tipo/:id/impacto', (req, res) => {
    const { tipo, id } = req.params;
    if (!tipoValido(tipo, res)) return;
    const impacto = calcularImpacto(tipo, id);
    if (!impacto) return res.status(404).json({ error: 'Registro não encontrado' });
    res.json(impacto);
  });

  app.delete('/api/cadastros/:tipo/:id', (req, res) => {
    const { tipo, id } = req.params;
    if (!tipoValido(tipo, res)) return;
    const impacto = calcularImpacto(tipo, id);
    if (!impacto) return res.status(404).json({ error: 'Registro não encontrado' });
    if (String(req.body?.confirmacao ?? '').trim() !== impacto.nome.trim()) {
      return res.status(400).json({ error: 'Confirmação incorreta: digite exatamente o nome do registro.' });
    }
    if (impacto.bloqueado) return res.status(409).json({ error: impacto.motivo, impacto });
    try {
      db.transaction(() => excluir(tipo, id))();
    } catch (err: any) {
      console.error('Erro na exclusão em cascata:', err);
      return res.status(409).json({ error: 'Não foi possível excluir: o registro ainda possui dependências.' });
    }
    recordAudit(req, `EXCLUSAO_${ENTIDADE[tipo].toUpperCase()}_CASCATA`, ENTIDADE[tipo], id, { ...impacto }, null,
      'Exclusão em cascata com confirmação digitada');
    res.json({ success: true, impacto });
  });

  // ---------- Equipes ----------
  app.get('/api/equipes', (req, res) => {
    const { unit_id } = req.query;
    res.json(db.prepare(`
      SELECT t.*, u.nome AS unidade_nome, u.lote_id
      FROM teams t JOIN units u ON u.id = t.unit_id
      ${unit_id ? 'WHERE t.unit_id = ?' : ''}
      ORDER BY u.nome COLLATE NOCASE, t.nome COLLATE NOCASE`).all(...(unit_id ? [unit_id] : [])));
  });

  app.post('/api/equipes', (req, res) => {
    const { id, unit_id, nome, ine, tipo, codigo_local } = req.body ?? {};
    if (!texto(nome) || !unit_id) return res.status(400).json({ error: 'Nome e unidade são obrigatórios' });
    if (!db.prepare('SELECT id FROM units WHERE id = ?').get(unit_id)) return res.status(404).json({ error: 'Unidade não encontrada' });
    const tipoEq = texto(tipo) ?? 'ESF';
    if (!TIPOS_EQUIPE.includes(tipoEq as any)) return res.status(400).json({ error: 'Tipo de equipe inválido' });
    const ineLimpo = texto(ine)?.replace(/\D/g, '') ?? null;
    if (ineLimpo && ineLimpo.length !== 10) return res.status(400).json({ error: 'O INE deve ter 10 dígitos.' });

    const existente = id ? db.prepare('SELECT * FROM teams WHERE id = ?').get(id) as any : null;
    if (id && !existente) return res.status(404).json({ error: 'Equipe não encontrada' });
    if (db.prepare('SELECT 1 FROM teams WHERE unit_id = ? AND nome = ? COLLATE NOCASE AND id <> ?').get(unit_id, texto(nome), id ?? '')) {
      return res.status(409).json({ error: 'Já existe uma equipe com esse nome nesta unidade.' });
    }
    if (existente && existente.unit_id !== unit_id
      && db.prepare('SELECT 1 FROM vinculos_mensais WHERE team_id = ?').get(existente.id)) {
      return res.status(409).json({ error: 'A equipe tem profissionais vinculados: não é possível mudá-la de unidade.' });
    }

    const teamId = id ?? novoId('team');
    db.prepare(`INSERT INTO teams (id, unit_id, nome, ine, tipo, codigo_local) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET unit_id = excluded.unit_id, nome = excluded.nome, ine = excluded.ine, tipo = excluded.tipo, codigo_local = excluded.codigo_local`)
      .run(teamId, unit_id, texto(nome), ineLimpo, tipoEq, texto(codigo_local));
    recordAudit(req, id ? 'EDICAO' : 'CRIACAO', 'EQUIPE', teamId, existente, { nome: texto(nome), unit_id, tipo: tipoEq });
    res.json({ success: true, id: teamId });
  });

  // ---------- Cargos ----------
  app.post('/api/cargos', (req, res) => {
    const { id } = req.body ?? {};
    const nome = texto(req.body?.nome);
    const cbo = texto(req.body?.cbo);
    if (!nome) return res.status(400).json({ error: 'Nome do cargo é obrigatório' });
    if (!cbo || !/^\d{6}$/.test(cbo)) return res.status(400).json({ error: 'CBO deve ter exatamente 6 dígitos' });
    const isAcs = isCargoAcs(cbo) ? 1 : 0;

    const atual = id ? (db.prepare('SELECT * FROM cargos WHERE id = ?').get(id) as any) : null;
    if (id && !atual) return res.status(404).json({ error: 'Cargo não encontrado' });
    if (atual && atual.is_acs !== isAcs) {
      const enc = n(`SELECT COUNT(*) n FROM vinculos_mensais v JOIN competencias c ON c.id = v.competencia_id
                     WHERE v.cargo_id = ? AND c.estado = 'encerrada'`, id);
      if (enc > 0) return res.status(409).json({ error: 'Não é possível alterar o CBO de/para ACS: há vínculos em competência encerrada.' });
    }

    const cargoId = atual ? id : novoId('cargo');
    db.transaction(() => {
      db.prepare(`
        INSERT INTO cargos (id, nome, cbo, is_acs) VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, cbo = excluded.cbo, is_acs = excluded.is_acs
      `).run(cargoId, nome, cbo, isAcs);
      if (!isAcs) {
        db.prepare('DELETE FROM acs_populacao WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE cargo_id = ?)').run(cargoId);
      }
    })();
    recordAudit(req, atual ? 'EDICAO' : 'CRIACAO', 'CARGO', cargoId, atual ?? null, { nome, cbo, is_acs: isAcs });
    res.json({ success: true, id: cargoId, is_acs: isAcs });
  });

  // ---------- Metas do cargo (ligação cargo ↔ meta e metas fora do contrato) ----------
  const modeloPadrao = (contratoId: string): string | null => {
    const comp = db.prepare(`SELECT meta_versao_id FROM competencias WHERE contrato_id = ? AND estado <> 'encerrada' ORDER BY ano DESC, mes DESC LIMIT 1`).get(contratoId) as any;
    if (comp) return comp.meta_versao_id;
    const m = db.prepare(`SELECT id FROM meta_modelos WHERE contrato_id = ? ORDER BY COALESCE(vigencia_inicio, '') DESC LIMIT 1`).get(contratoId) as any;
    return m?.id ?? null;
  };

  app.get('/api/cargos/:id/metas', (req, res) => {
    const cargoId = req.params.id;
    const contratoId = String(req.query.contrato_id || '');
    const loteId = String(req.query.lote_id || '');
    if (!db.prepare('SELECT 1 FROM cargos WHERE id = ?').get(cargoId)) return res.status(404).json({ error: 'Cargo não encontrado' });
    if (!db.prepare('SELECT 1 FROM contract_lots WHERE id = ? AND contract_id = ?').get(loteId, contratoId)) return res.status(400).json({ error: 'Informe o contrato e o lote.' });
    const modelos = db.prepare(`SELECT id, versao, descricao FROM meta_modelos WHERE contrato_id = ? ORDER BY COALESCE(vigencia_inicio, '')`).all(contratoId) as any[];
    const modeloId = String(req.query.modelo_id || '') || modeloPadrao(contratoId);
    const plano = modeloId ? db.prepare(`
      SELECT i.id, i.codigo_atividade, i.descricao_atividade, i.servico, i.carga_horaria_ref, i.periodicidade, i.quantidade_referencia,
             i.cargo_id AS cargo_original, c.nome AS cargo_original_nome, i.lote_id,
             EXISTS (SELECT 1 FROM cargo_metas cm WHERE cm.cargo_id = ? AND cm.meta_modelo_item_id = i.id) AS ligado
      FROM meta_modelo_itens i LEFT JOIN cargos c ON c.id = i.cargo_id
      WHERE i.modelo_id = ? AND i.natureza = 'individual' AND (i.lote_id IS NULL OR i.lote_id = ?)
      ORDER BY ligado DESC, i.servico, i.ordem, i.codigo_atividade
    `).all(cargoId, modeloId, loteId) : [];
    const avulsas = db.prepare(`SELECT id, codigo, descricao, periodicidade, quantidade_referencia FROM metas_avulsas
      WHERE ativa = 1 AND contrato_id = ? AND lote_id = ? AND cargo_id = ? ORDER BY criado_em, id`).all(contratoId, loteId, cargoId);
    res.json({ modelo_id: modeloId, modelos, plano, avulsas });
  });

  class Simulacao extends Error { constructor(public payload: unknown) { super('simulacao'); } }

  app.put('/api/cargos/:id/metas', (req, res) => {
    const cargoId = req.params.id;
    const { contrato_id: contratoId, lote_id: loteId, modelo_id: modeloId, item_ids: itemIds, avulsas, simular } = req.body ?? {};
    const cargo = db.prepare('SELECT * FROM cargos WHERE id = ?').get(cargoId) as any;
    if (!cargo) return res.status(404).json({ error: 'Cargo não encontrado' });
    if (!db.prepare('SELECT 1 FROM contract_lots WHERE id = ? AND contract_id = ?').get(loteId, contratoId)) return res.status(400).json({ error: 'Informe o contrato e o lote.' });
    if (!db.prepare('SELECT 1 FROM meta_modelos WHERE id = ? AND contrato_id = ?').get(modeloId, contratoId)) return res.status(400).json({ error: 'Versão do plano inválida para este contrato.' });
    if (!Array.isArray(itemIds) || !Array.isArray(avulsas ?? [])) return res.status(400).json({ error: 'Lista de metas inválida.' });
    for (const a of avulsas ?? []) {
      if (!String(a?.descricao ?? '').trim()) return res.status(400).json({ error: 'Toda meta fora do contrato precisa de uma descrição.' });
      if (!['semanal', 'mensal'].includes(a?.periodicidade)) return res.status(400).json({ error: 'Periodicidade da meta fora do contrato inválida.' });
    }
    const validos = new Set((db.prepare(`SELECT id FROM meta_modelo_itens WHERE modelo_id = ? AND natureza = 'individual'`).all(modeloId) as any[]).map((r) => r.id));
    if (itemIds.some((i: string) => !validos.has(i))) return res.status(400).json({ error: 'Há meta que não pertence a esta versão do plano.' });

    const executar = db.transaction(() => {
      db.prepare('DELETE FROM cargo_metas WHERE cargo_id = ? AND meta_modelo_item_id IN (SELECT id FROM meta_modelo_itens WHERE modelo_id = ?)').run(cargoId, modeloId);
      const lig = db.prepare('INSERT OR IGNORE INTO cargo_metas (cargo_id, meta_modelo_item_id) VALUES (?, ?)');
      for (const i of itemIds) lig.run(cargoId, i);

      const atuais = new Set((db.prepare('SELECT id FROM metas_avulsas WHERE contrato_id = ? AND lote_id = ? AND cargo_id = ? AND ativa = 1').all(contratoId, loteId, cargoId) as any[]).map((r) => r.id));
      const mantidas = new Set<string>();
      for (const a of avulsas ?? []) {
        const qtd = a.quantidade_referencia === '' || a.quantidade_referencia == null ? null : Math.max(0, parseInt(a.quantidade_referencia, 10) || 0);
        if (a.id && atuais.has(a.id)) {
          db.prepare('UPDATE metas_avulsas SET codigo = ?, descricao = ?, periodicidade = ?, quantidade_referencia = ? WHERE id = ?')
            .run(texto(a.codigo), String(a.descricao).trim(), a.periodicidade, qtd, a.id);
          mantidas.add(a.id);
        } else {
          const nid = novoId('av');
          db.prepare(`INSERT INTO metas_avulsas (id, contrato_id, lote_id, cargo_id, codigo, descricao, periodicidade, quantidade_referencia, criado_por)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(nid, contratoId, loteId, cargoId, texto(a.codigo), String(a.descricao).trim(), a.periodicidade, qtd, req.user!.nome);
          mantidas.add(nid);
        }
      }
      for (const id of atuais) if (!mantidas.has(id)) db.prepare('UPDATE metas_avulsas SET ativa = 0 WHERE id = ?').run(id);

      // Aplica nas competências não encerradas do contrato: vínculos do cargo nas unidades do lote.
      const vinculos = db.prepare(`
        SELECT v.id, v.competencia_id FROM vinculos_mensais v
        JOIN competencias c ON c.id = v.competencia_id JOIN units u ON u.id = v.unit_id
        WHERE v.cargo_id = ? AND c.contrato_id = ? AND c.estado <> 'encerrada' AND u.lote_id = ?`).all(cargoId, contratoId, loteId) as any[];
      const porMeta = new Map<string, { descricao: string; ganham: number; perdem: number }>();
      let afetados = 0;
      for (const v of vinculos) {
        const d = gerarMetasDoVinculo(v.id, v.competencia_id, cargoId, 'meta_desvinculada');
        if (d.ganhas.length || d.perdidas.length) afetados++;
        for (const g of d.ganhas) { const x = porMeta.get(g.ref_id) ?? { descricao: g.descricao, ganham: 0, perdem: 0 }; x.ganham++; porMeta.set(g.ref_id, x); }
        for (const p of d.perdidas) { const x = porMeta.get(p.ref_id) ?? { descricao: p.descricao, ganham: 0, perdem: 0 }; x.perdem++; porMeta.set(p.ref_id, x); }
      }
      const resultado = {
        vinculos_considerados: vinculos.length, vinculos_afetados: afetados,
        competencias: new Set(vinculos.map((v) => v.competencia_id)).size,
        impacto: [...porMeta.values()].sort((a, b) => a.descricao.localeCompare(b.descricao)),
        aplicado: !simular,
      };
      if (simular) throw new Simulacao(resultado);
      return resultado;
    });

    try {
      const r = executar();
      recordAudit(req, 'ALTERACAO_METAS_CARGO', 'CARGO', cargoId, null, { cargo: cargo.nome, contrato_id: contratoId, lote_id: loteId, metas_plano: itemIds.length, metas_fora_do_contrato: (avulsas ?? []).length, vinculos_afetados: r.vinculos_afetados });
      res.json({ success: true, ...r });
    } catch (e) {
      if (e instanceof Simulacao) return res.json({ success: true, ...(e.payload as object) });
      throw e;
    }
  });

  app.get('/api/vinculos/previa-metas', (req, res) => {
    const { competencia_id, unit_id, cargo_id } = req.query as Record<string, string>;
    const ch = parseInt(String(req.query.carga_horaria ?? '40'), 10) || 40;
    if (!competencia_id || !unit_id || !cargo_id) return res.status(400).json({ error: 'Informe competência, unidade e cargo.' });
    const vinculoId = typeof req.query.vinculo_id === 'string' ? req.query.vinculo_id : '';
    const desejadas = previaMetasDoVinculo(competencia_id, unit_id, cargo_id, ch);
    let removidas: { descricao: string }[] = [];
    if (vinculoId) {
      const atuais = db.prepare(`SELECT descricao_atividade AS descricao, COALESCE(meta_modelo_item_id, meta_avulsa_id) AS ref_id FROM vinculo_metas WHERE vinculo_id = ? AND arquivada_em IS NULL`).all(vinculoId) as any[];
      const novas = new Set(desejadas.map((d) => d.ref_id));
      removidas = atuais.filter((a) => !novas.has(a.ref_id)).map((a) => ({ descricao: a.descricao }));
    }
    res.json({ metas: desejadas, arquivadas: removidas });
  });

  // ---------- Edição de vínculo ----------
  app.put('/api/vinculos/:id', (req, res) => {
    const { id } = req.params;
    const v = db.prepare(`
      SELECT v.*, comp.estado AS comp_estado, comp.nome AS comp_nome, p.nome_completo AS professional_nome
      FROM vinculos_mensais v
      JOIN competencias comp ON comp.id = v.competencia_id
      JOIN professionals p ON p.id = v.professional_id
      WHERE v.id = ?`).get(id) as any;
    if (!v) return res.status(404).json({ error: 'Vínculo não encontrado' });
    if (v.comp_estado === 'encerrada') return res.status(403).json({ error: 'Não é possível editar vínculos de competência encerrada' });

    const unitId = req.body?.unit_id || v.unit_id;
    const cargoId = req.body?.cargo_id || v.cargo_id;
    const ch = req.body?.carga_horaria ? Math.max(1, parseInt(req.body.carga_horaria, 10) || v.carga_horaria) : v.carga_horaria;

    if (!db.prepare('SELECT id FROM units WHERE id = ?').get(unitId)) return res.status(404).json({ error: 'Unidade não encontrada' });
    const cargo = db.prepare('SELECT * FROM cargos WHERE id = ?').get(cargoId) as any;
    if (!cargo) return res.status(404).json({ error: 'Cargo não encontrado' });

    // Equipe: só muda se vier no corpo. Trocar de unidade solta o vínculo da equipe (a equipe pertence a uma unidade).
    const temEquipeNoCorpo = req.body && 'team_id' in req.body;
    let teamId: string | null = temEquipeNoCorpo ? (req.body.team_id || null) : v.team_id;
    if (!temEquipeNoCorpo && unitId !== v.unit_id) teamId = null;
    if (teamId && (teamId !== v.team_id || unitId !== v.unit_id)) {
      const e = validarEquipeDoVinculo({ competencia_id: v.competencia_id, professional_id: v.professional_id, unit_id: unitId, team_id: teamId, vinculo_id: id });
      if (e) return res.status(e.status).json({ error: e.erro });
    }

    const mudouCargo = cargoId !== v.cargo_id;
    const mudouMetas = mudouCargo || unitId !== v.unit_id || ch !== v.carga_horaria;

    db.transaction(() => {
      // Ao mudar de unidade ou cargo no mesmo cargo/unidade, o vínculo vai para o fim do grupo novo.
      const ordem = (unitId !== v.unit_id || mudouCargo)
        ? n(`SELECT COALESCE(MAX(ordem), 0) + 1 n FROM vinculos_mensais WHERE competencia_id = ? AND unit_id = ? AND cargo_id = ?`, v.competencia_id, unitId, cargoId)
        : v.ordem;
      db.prepare(`UPDATE vinculos_mensais SET unit_id = ?, cargo_id = ?, carga_horaria = ?, ordem = ?, team_id = ?, version = version + 1 WHERE id = ?`)
        .run(unitId, cargoId, ch, ordem, teamId, id);
      if (mudouMetas) {
        // Metas que deixam de valer são arquivadas (a produção lançada é preservada); as novas são geradas.
        gerarMetasDoVinculo(id, v.competencia_id, cargoId, mudouCargo ? 'troca_cargo' : 'alteracao_vinculo');
      }
      if (isCargoAcs(cargo.cbo)) {
        if ('acs_populacao' in (req.body ?? {}) || mudouCargo) {
          const pop = limparPopulacao(req.body?.acs_populacao);
          db.prepare(`
            INSERT INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by, updated_at)
            VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(vinculo_id) DO UPDATE SET populacao = excluded.populacao, updated_by = excluded.updated_by, updated_at = CURRENT_TIMESTAMP
          `).run(`pop-${id}`, id, v.competencia_id, pop, req.user!.nome);
        }
      } else {
        db.prepare('DELETE FROM acs_populacao WHERE vinculo_id = ?').run(id);
      }
    })();

    recordAudit(req, 'EDICAO_VINCULO', 'VINCULO_MENSAL', id,
      { unit_id: v.unit_id, cargo_id: v.cargo_id, carga_horaria: v.carga_horaria, team_id: v.team_id },
      { unit_id: unitId, cargo_id: cargoId, carga_horaria: ch, team_id: teamId, profissional: v.professional_nome, competencia: v.comp_nome });
    res.json({ success: true, id });
  });

  // ---------- Enquadramentos ----------
  app.get('/api/profissionais/:id/enquadramentos', (req, res) => {
    res.json(db.prepare(`${ENQ_SELECT} WHERE e.professional_id = ? ORDER BY COALESCE(e.data_inicio, '') DESC, e.created_at DESC`).all(req.params.id));
  });

  app.post('/api/profissionais/:id/enquadramentos', (req, res) => {
    const profId = req.params.id;
    const prof = db.prepare('SELECT nome_completo FROM professionals WHERE id = ?').get(profId) as any;
    if (!prof) return res.status(404).json({ error: 'Profissional não encontrado' });

    const b = req.body ?? {};
    const dados = {
      contract_id: texto(b.contract_id),
      termo_referencia_id: texto(b.termo_referencia_id),
      aditivo_id: texto(b.aditivo_id),
      apostilamento_id: texto(b.apostilamento_id),
      plano_trabalho_ref: texto(b.plano_trabalho_ref),
      data_inicio: texto(b.data_inicio),
      data_fim: texto(b.data_fim),
      observacao: texto(b.observacao),
    };
    const instrumentos = dados.contract_id ? instrumentosDoContrato(dados.contract_id) : null;
    const erros = validarEnquadramento(dados, instrumentos);
    if (erros.length) return res.status(400).json({ error: erros.join(' ') });

    const existente = b.id ? (db.prepare('SELECT * FROM profissional_enquadramentos WHERE id = ? AND professional_id = ?').get(b.id, profId) as any) : null;
    if (b.id && !existente) return res.status(404).json({ error: 'Enquadramento não encontrado' });
    const enqId = existente ? existente.id : novoId('enq');

    db.prepare(`
      INSERT INTO profissional_enquadramentos
        (id, professional_id, contract_id, termo_referencia_id, aditivo_id, apostilamento_id, plano_trabalho_ref, data_inicio, data_fim, observacao)
      VALUES (@id, @professional_id, @contract_id, @termo_referencia_id, @aditivo_id, @apostilamento_id, @plano_trabalho_ref, @data_inicio, @data_fim, @observacao)
      ON CONFLICT(id) DO UPDATE SET
        contract_id = excluded.contract_id, termo_referencia_id = excluded.termo_referencia_id, aditivo_id = excluded.aditivo_id,
        apostilamento_id = excluded.apostilamento_id, plano_trabalho_ref = excluded.plano_trabalho_ref,
        data_inicio = excluded.data_inicio, data_fim = excluded.data_fim, observacao = excluded.observacao, updated_at = CURRENT_TIMESTAMP
    `).run({ id: enqId, professional_id: profId, ...dados });

    recordAudit(req, existente ? 'EDICAO_ENQUADRAMENTO' : 'CRIACAO_ENQUADRAMENTO', 'ENQUADRAMENTO', enqId, existente ?? null, { profissional: prof.nome_completo, ...dados });
    res.json({ success: true, id: enqId });
  });

  app.delete('/api/enquadramentos/:id', (req, res) => {
    const e = db.prepare('SELECT * FROM profissional_enquadramentos WHERE id = ?').get(req.params.id) as any;
    if (!e) return res.status(404).json({ error: 'Enquadramento não encontrado' });
    db.prepare('DELETE FROM profissional_enquadramentos WHERE id = ?').run(req.params.id);
    recordAudit(req, 'EXCLUSAO_ENQUADRAMENTO', 'ENQUADRAMENTO', req.params.id, e, null);
    res.json({ success: true });
  });

  app.get('/api/contratos/:id/profissionais', (req, res) => {
    res.json(db.prepare(`
      SELECT e.id, e.professional_id, p.nome_completo AS professional_nome, p.situacao, e.data_inicio, e.data_fim,
             e.plano_trabalho_ref, tr.numero_tr AS tr_numero, ad.numero AS aditivo_numero, ap.numero AS apostilamento_numero
      FROM profissional_enquadramentos e
      JOIN professionals p ON p.id = e.professional_id
      LEFT JOIN contract_termo_referencia tr ON tr.id = e.termo_referencia_id
      LEFT JOIN contract_aditivos ad ON ad.id = e.aditivo_id
      LEFT JOIN contract_apostilamentos ap ON ap.id = e.apostilamento_id
      WHERE e.contract_id = ? ORDER BY p.nome_completo
    `).all(req.params.id));
  });
}
