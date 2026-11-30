import crypto from 'crypto';
import type { Express } from 'express';
import { db } from './db';
import { recordAudit } from './routes-auth';
import { gerarMetasDoVinculo } from './vinculos';
import { gravarSemanas, semanasDaCompetencia } from './semanas';
import { semanasPadrao, validarSemanas } from '../domain/redistribution';
import { modeloParaCompetencia } from '../domain/planoTrabalho';
import { isCargoAcs } from '../domain/acs';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

/**
 * Copia a configuração (vínculos, ordem, população ACS como sugestão e metas não arquivadas) de uma competência
 * para outra. NUNCA copia produção. Com versões de plano diferentes, as metas são geradas de novo para o destino.
 */
export function copiarConfiguracao(sourceId: string, targetId: string): { copiados: number; regerou: boolean } {
  const source = db.prepare('SELECT * FROM competencias WHERE id = ?').get(sourceId) as any;
  const target = db.prepare('SELECT * FROM competencias WHERE id = ?').get(targetId) as any;
  const regerar = source.meta_versao_id !== target.meta_versao_id;
  const vinculos = db.prepare('SELECT * FROM vinculos_mensais WHERE competencia_id = ? ORDER BY unit_id, cargo_id, ordem, id').all(sourceId) as any[];
  let copiados = 0;
  for (const v of vinculos) {
    const novoId = `vinc-${crypto.createHash('sha1').update(v.id).digest('hex').slice(0, 10)}-${targetId}`;
    if (db.prepare('SELECT 1 FROM vinculos_mensais WHERE id = ?').get(novoId)) continue;
    db.prepare(`INSERT INTO vinculos_mensais (id, competencia_id, professional_id, unit_id, cargo_id, carga_horaria, data_entrada, data_saida, ordem, team_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(novoId, targetId, v.professional_id, v.unit_id, v.cargo_id, v.carga_horaria, v.data_entrada, v.data_saida, v.ordem ?? 0, v.team_id ?? null);

    const cargo = db.prepare('SELECT cbo FROM cargos WHERE id = ?').get(v.cargo_id) as any;
    const pop = isCargoAcs(cargo?.cbo) ? db.prepare('SELECT populacao FROM acs_populacao WHERE vinculo_id = ?').get(v.id) as any : undefined;
    if (pop !== undefined) {
      db.prepare('INSERT INTO acs_populacao (id, vinculo_id, competencia_id, populacao, updated_by) VALUES (?, ?, ?, ?, ?)')
        .run(`pop-${novoId}`, novoId, targetId, pop?.populacao ?? null, `Sugerido de ${source.nome}`);
    }

    if (regerar) {
      gerarMetasDoVinculo(novoId, targetId);
    } else {
      const metas = db.prepare('SELECT * FROM vinculo_metas WHERE vinculo_id = ? AND arquivada_em IS NULL').all(v.id) as any[];
      for (const m of metas) {
        db.prepare(`INSERT INTO vinculo_metas (id, competencia_id, vinculo_id, meta_modelo_item_id, meta_avulsa_id, descricao_atividade, periodicidade,
          quantidade_referencia, meta_mensal, is_total_resumo, ordem) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(`vm-${novoId}-${m.meta_modelo_item_id ?? m.meta_avulsa_id}`, targetId, novoId, m.meta_modelo_item_id, m.meta_avulsa_id,
            m.descricao_atividade, m.periodicidade, m.quantidade_referencia, m.meta_mensal, m.is_total_resumo, m.ordem);
      }
    }
    copiados++;
  }
  return { copiados, regerou: regerar };
}

/** Competência mais recente do contrato anterior ao mês informado (qualquer estado). */
function competenciaDeOrigem(contratoId: string, ano: number, mes: number) {
  return db.prepare(`SELECT * FROM competencias WHERE contrato_id = ? AND (ano < ? OR (ano = ? AND mes < ?)) ORDER BY ano DESC, mes DESC LIMIT 1`)
    .get(contratoId, ano, ano, mes) as any;
}

function validarMes(contratoId: unknown, ano: unknown, mes: unknown): { erro?: string; contrato?: any; ano?: number; mes?: number } {
  const a = Number(ano), m = Number(mes);
  if (!Number.isInteger(a) || a < 2000 || a > 2100 || !Number.isInteger(m) || m < 1 || m > 12) return { erro: 'Informe um mês e um ano válidos.' };
  const contrato = db.prepare('SELECT * FROM contracts WHERE id = ?').get(String(contratoId ?? '')) as any;
  if (!contrato) return { erro: 'Contrato não encontrado.' };
  if (db.prepare('SELECT 1 FROM competencias WHERE contrato_id = ? AND ano = ? AND mes = ?').get(contrato.id, a, m)) {
    return { erro: `A competência ${MESES[m - 1]}/${a} já existe neste contrato.` };
  }
  return { contrato, ano: a, mes: m };
}

export function registerCompetenciaRoutes(app: Express) {
  // Prévia da nova competência: profissionais herdados da competência anterior e semanas pré-preenchidas.
  app.get('/api/competencias/nova/previa', (req, res) => {
    const v = validarMes(req.query.contrato_id, req.query.ano, req.query.mes);
    if (v.erro) return res.status(400).json({ error: v.erro });
    const modelos = db.prepare('SELECT id, versao, vigencia_inicio FROM meta_modelos WHERE contrato_id = ?').all(v.contrato.id) as any[];
    const modelo = modeloParaCompetencia(v.ano!, v.mes!, modelos) || modelos[0];
    if (!modelo) return res.status(400).json({ error: 'Este contrato não tem nenhuma versão de metas (plano de trabalho) cadastrada.' });
    const origem = competenciaDeOrigem(v.contrato.id, v.ano!, v.mes!);
    const profissionais = origem ? db.prepare(`
      SELECT p.nome_completo AS profissional, u.nome AS unidade, c.nome AS cargo, vm.carga_horaria,
        (SELECT COUNT(*) FROM vinculo_metas m WHERE m.vinculo_id = vm.id AND m.arquivada_em IS NULL) AS metas_ativas
      FROM vinculos_mensais vm JOIN professionals p ON p.id = vm.professional_id JOIN units u ON u.id = vm.unit_id JOIN cargos c ON c.id = vm.cargo_id
      WHERE vm.competencia_id = ? ORDER BY u.nome, c.nome, vm.ordem, p.nome_completo`).all(origem.id) : [];
    res.json({
      nome: `${MESES[v.mes! - 1]}/${v.ano}`,
      origem: origem ? { id: origem.id, nome: origem.nome } : null,
      versao_plano: modelo.versao,
      regera_metas: !!origem && origem.meta_versao_id !== modelo.id,
      profissionais,
      semanas: semanasPadrao(v.ano!, v.mes!),
    });
  });

  // Cria a competência: semanas, profissionais importados da anterior e produção ZERADA, numa única transação.
  app.post('/api/competencias/nova', (req, res) => {
    const { contrato_id, ano, mes, semanas } = req.body ?? {};
    const v = validarMes(contrato_id, ano, mes);
    if (v.erro) return res.status(400).json({ error: v.erro });
    const erroSemanas = validarSemanas(v.ano!, v.mes!, semanas);
    if (erroSemanas) return res.status(400).json({ error: erroSemanas });
    const modelos = db.prepare('SELECT id, versao, vigencia_inicio FROM meta_modelos WHERE contrato_id = ?').all(v.contrato.id) as any[];
    const modelo = modeloParaCompetencia(v.ano!, v.mes!, modelos) || modelos[0];
    if (!modelo) return res.status(400).json({ error: 'Este contrato não tem nenhuma versão de metas (plano de trabalho) cadastrada.' });

    const mm = String(v.mes).padStart(2, '0');
    const id = db.prepare('SELECT 1 FROM competencias WHERE id = ?').get(`${v.ano}-${mm}`) ? `${v.contrato.id}-${v.ano}-${mm}` : `${v.ano}-${mm}`;
    const nome = `${MESES[v.mes! - 1]}/${v.ano}`;
    const origem = competenciaDeOrigem(v.contrato.id, v.ano!, v.mes!);

    const resultado = db.transaction(() => {
      db.prepare(`INSERT INTO competencias (id, nome, ano, mes, estado, contrato_id, meta_versao_id) VALUES (?, ?, ?, ?, 'em_preparacao', ?, ?)`)
        .run(id, nome, v.ano, v.mes, v.contrato.id, modelo.id);
      gravarSemanas(db, id, semanas);
      return origem ? copiarConfiguracao(origem.id, id) : { copiados: 0, regerou: false };
    })();
    recordAudit(req, 'CRIACAO', 'COMPETENCIA', id, null, { nome, ano: v.ano, mes: v.mes, origem: origem?.id ?? null, vinculos_importados: resultado.copiados, semanas: semanas.length });
    res.status(201).json({ success: true, id, nome, vinculos_importados: resultado.copiados, metas_regeradas: resultado.regerou });
  });

  // Edição das semanas depois da criação (competência não encerrada).
  // Cada item traz o `numero` atual (ou nenhum, se for semana nova); a produção acompanha a semana ao renumerar.
  app.put('/api/competencias/:id/semanas', (req, res) => {
    const comp = db.prepare('SELECT * FROM competencias WHERE id = ?').get(req.params.id) as any;
    if (!comp) return res.status(404).json({ error: 'Competência não encontrada' });
    if (comp.estado === 'encerrada') return res.status(403).json({ error: 'Competência encerrada: as semanas não podem ser alteradas.' });
    const itens = req.body?.semanas as { numero?: number; data_inicio: string; data_fim: string }[];
    const erro = validarSemanas(comp.ano, comp.mes, itens);
    if (erro) return res.status(400).json({ error: erro });

    const atuais = semanasDaCompetencia(db, comp.id);
    const mantidos = new Set(itens.map((i) => i.numero).filter((n): n is number => typeof n === 'number'));
    const removidas = atuais.filter((s) => !mantidos.has(s.numero));
    for (const r of removidas) {
      const n = (db.prepare('SELECT COUNT(*) n FROM producoes_semanais WHERE competencia_id = ? AND semana = ? AND quantidade IS NOT NULL').get(comp.id, r.numero) as any).n;
      if (n > 0) return res.status(409).json({ error: `A semana ${r.numero} tem produção lançada e não pode ser removida.` });
    }
    db.transaction(() => {
      for (const r of removidas) db.prepare('DELETE FROM producoes_semanais WHERE competencia_id = ? AND semana = ?').run(comp.id, r.numero);
      // Renumera a produção pelo novo índice (via deslocamento temporário de 1000, por causa do UNIQUE e do CHECK semana >= 1).
      itens.forEach((it, i) => {
        if (typeof it.numero === 'number' && it.numero !== i + 1) {
          db.prepare('UPDATE producoes_semanais SET semana = ? WHERE competencia_id = ? AND semana = ?').run(1000 + i + 1, comp.id, it.numero);
        }
      });
      db.prepare('UPDATE producoes_semanais SET semana = semana - 1000 WHERE competencia_id = ? AND semana >= 1000').run(comp.id);
      gravarSemanas(db, comp.id, itens);
    })();
    recordAudit(req, 'EDICAO_SEMANAS', 'COMPETENCIA', comp.id, { semanas: atuais }, { semanas: itens });
    res.json({ success: true, semanas: semanasDaCompetencia(db, comp.id) });
  });
}
