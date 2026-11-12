import crypto from 'crypto';
import type { Express, Response } from 'express';
import { db } from './db';
import { recordAudit } from './routes-auth';
import { gerarMetasDoVinculo, limparPopulacao } from './vinculos';
import { isCargoAcs } from '../domain/acs';
import { validarEnquadramento } from '../domain/enquadramento';

type Tipo = 'unidade' | 'equipe' | 'cargo' | 'profissional';
const TIPOS: Tipo[] = ['unidade', 'equipe', 'cargo', 'profissional'];
const ENTIDADE: Record<Tipo, string> = { unidade: 'UNIDADE', equipe: 'EQUIPE', cargo: 'CARGO', profissional: 'PROFISSIONAL' };

interface Impacto {
  nome: string;
  equipes: number;
  vinculos: number;
  /** Equipe: vínculos que passam a "Geral da unidade" (não são removidos). */
  vinculos_sem_equipe: number;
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
    nome: reg.nome, equipes: 0, vinculos: 0, vinculos_sem_equipe: 0, metas: 0, producoes: 0, populacoes: 0,
    enquadramentos: 0, itens_plano: 0, competencias_encerradas: [], bloqueado: false, motivo: null,
  };
  let encerradas: any[] = [];

  if (tipo === 'unidade') {
    r.equipes = n('SELECT COUNT(*) n FROM teams WHERE unit_id = ?', id);
    r.vinculos = n('SELECT COUNT(*) n FROM vinculos_mensais WHERE unit_id = ?', id);
    r.metas = n(`SELECT COUNT(*) n FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE unit_id = ?)
                 OR team_id IN (SELECT id FROM teams WHERE unit_id = ?)`, id, id);
    r.producoes = n(`SELECT COUNT(*) n FROM producoes_semanais WHERE vinculo_meta_id IN (
        SELECT id FROM vinculo_metas WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE unit_id = ?)
        OR team_id IN (SELECT id FROM teams WHERE unit_id = ?))`, id, id);
    r.populacoes = n('SELECT COUNT(*) n FROM acs_populacao WHERE vinculo_id IN (SELECT id FROM vinculos_mensais WHERE unit_id = ?)', id);
    encerradas = db.prepare(`SELECT DISTINCT c.id, c.nome FROM competencias c WHERE c.estado = 'encerrada' AND (
        c.id IN (SELECT competencia_id FROM vinculos_mensais WHERE unit_id = ?)
        OR c.id IN (SELECT competencia_id FROM vinculo_metas WHERE team_id IN (SELECT id FROM teams WHERE unit_id = ?)))`).all(id, id);
  } else if (tipo === 'equipe') {
    r.vinculos_sem_equipe = n('SELECT COUNT(*) n FROM vinculos_mensais WHERE team_id = ?', id);
    r.metas = n('SELECT COUNT(*) n FROM vinculo_metas WHERE team_id = ?', id);
    r.producoes = n('SELECT COUNT(*) n FROM producoes_semanais WHERE vinculo_meta_id IN (SELECT id FROM vinculo_metas WHERE team_id = ?)', id);
    encerradas = db.prepare(`SELECT DISTINCT c.id, c.nome FROM competencias c WHERE c.estado = 'encerrada' AND (
        c.id IN (SELECT competencia_id FROM vinculos_mensais WHERE team_id = ?)
        OR c.id IN (SELECT competencia_id FROM vinculo_metas WHERE team_id = ?))`).all(id, id);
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
    db.prepare('DELETE FROM teams WHERE unit_id = ?').run(id); // metas de equipe caem por cascade
    db.prepare('DELETE FROM units WHERE id = ?').run(id);
  } else if (tipo === 'equipe') {
    db.prepare('UPDATE vinculos_mensais SET team_id = NULL, version = version + 1 WHERE team_id = ?').run(id);
    db.prepare('DELETE FROM teams WHERE id = ?').run(id);
  } else if (tipo === 'cargo') {
    apagarVinculos('cargo_id = ?', id);
    db.prepare('DELETE FROM vinculo_metas WHERE meta_modelo_item_id IN (SELECT id FROM meta_modelo_itens WHERE cargo_id = ?)').run(id);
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
    const teamId = 'team_id' in (req.body ?? {}) ? (req.body.team_id || null) : v.team_id;
    const ch = req.body?.carga_horaria ? Math.max(1, parseInt(req.body.carga_horaria, 10) || v.carga_horaria) : v.carga_horaria;

    if (!db.prepare('SELECT id FROM units WHERE id = ?').get(unitId)) return res.status(404).json({ error: 'Unidade não encontrada' });
    const cargo = db.prepare('SELECT * FROM cargos WHERE id = ?').get(cargoId) as any;
    if (!cargo) return res.status(404).json({ error: 'Cargo não encontrado' });
    if (teamId) {
      const t = db.prepare('SELECT unit_id FROM teams WHERE id = ?').get(teamId) as any;
      if (!t || t.unit_id !== unitId) return res.status(400).json({ error: 'A equipe selecionada não pertence à unidade' });
    }

    const mudouCargo = cargoId !== v.cargo_id;
    if (mudouCargo) {
      const comProducao = n(`SELECT COUNT(*) n FROM producoes_semanais WHERE vinculo_meta_id IN (SELECT id FROM vinculo_metas WHERE vinculo_id = ?)`, id);
      if (comProducao > 0) {
        return res.status(409).json({ error: 'Este vínculo já tem produção lançada; trocar o cargo apagaria os lançamentos. Remova o vínculo e crie outro, se for o caso.' });
      }
    }

    db.transaction(() => {
      db.prepare(`UPDATE vinculos_mensais SET unit_id = ?, team_id = ?, cargo_id = ?, carga_horaria = ?, version = version + 1 WHERE id = ?`)
        .run(unitId, teamId, cargoId, ch, id);
      if (mudouCargo) {
        db.prepare('DELETE FROM vinculo_metas WHERE vinculo_id = ?').run(id);
        gerarMetasDoVinculo(id, v.competencia_id, cargoId);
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
      { unit_id: v.unit_id, team_id: v.team_id, cargo_id: v.cargo_id, carga_horaria: v.carga_horaria },
      { unit_id: unitId, team_id: teamId, cargo_id: cargoId, carga_horaria: ch, profissional: v.professional_nome, competencia: v.comp_nome });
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
