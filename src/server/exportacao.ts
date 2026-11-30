import type { Express, Request, Response } from 'express';
import * as XLSX from 'xlsx';
import PDFDocument from 'pdfkit';
import { db } from './db';
import { recordAudit } from './routes-auth';
import { calculateRedistributionN } from '../domain/redistribution';
import { producoesDaCompetencia, semanasDaCompetencia } from './semanas';
import { isCargoAcs } from '../domain/acs';

export interface LinhaProducao {
  meta_id: string;
  competencia_id: string;
  competencia: string;
  unit_id: string;
  professional_id: string;
  /** Períodos das semanas da competência (para rotular as colunas). */
  periodos: { numero: number; data_inicio: string; data_fim: string }[];
  unidade: string;
  cargo: string;
  profissional: string;
  populacao: number | string;
  carga_horaria: number;
  atividade: string;
  total_resumo: boolean;
  periodicidade: string;
  meta_ref: number | string;
  meta_mensal: number;
  metas: number[];
  prod: (number | null)[];
  produzido: number;
  falta: number;
  pct: number | null;
}

const PERIODO: Record<string, string> = { semanal: 'Semanal', mensal: 'Mensal' };

export interface FiltroLinhas { lote_id?: string; unidade_ids?: string[]; equipe_ids?: string[]; professional_ids?: string[] }

export function linhasProducao(compId: string, filtro: FiltroLinhas = {}): LinhaProducao[] {
  const rows = db.prepare(`
    SELECT vm.id AS meta_id, v.unit_id AS unit_id, v.professional_id AS professional_id, u.nome AS unidade, c.nome AS cargo, c.cbo AS cbo, p.nome_completo AS profissional,
           ap.populacao AS populacao, v.carga_horaria, vm.descricao_atividade AS atividade, vm.is_total_resumo AS total_resumo,
           vm.periodicidade, vm.quantidade_referencia AS meta_ref, vm.meta_mensal
    FROM vinculos_mensais v
    JOIN units u ON u.id = v.unit_id
    JOIN cargos c ON c.id = v.cargo_id
    JOIN professionals p ON p.id = v.professional_id
    LEFT JOIN acs_populacao ap ON ap.vinculo_id = v.id
    JOIN vinculo_metas vm ON vm.vinculo_id = v.id
    WHERE v.competencia_id = ? AND vm.arquivada_em IS NULL
      ${filtro.lote_id ? 'AND u.lote_id = ?' : ''}
      ${filtro.unidade_ids?.length ? `AND v.unit_id IN (${filtro.unidade_ids.map(() => '?').join(',')})` : ''}
      ${filtro.equipe_ids?.length ? `AND v.team_id IN (${filtro.equipe_ids.map(() => '?').join(',')})` : ''}
      ${filtro.professional_ids?.length ? `AND v.professional_id IN (${filtro.professional_ids.map(() => '?').join(',')})` : ''}
    ORDER BY u.nome, c.nome, v.ordem, p.nome_completo, vm.ordem
  `).all(compId, ...(filtro.lote_id ? [filtro.lote_id] : []), ...(filtro.unidade_ids ?? []), ...(filtro.equipe_ids ?? []), ...(filtro.professional_ids ?? [])) as any[];

  const periodos = semanasDaCompetencia(db, compId);
  const prod = producoesDaCompetencia(db, compId);
  const comp = db.prepare('SELECT nome FROM competencias WHERE id = ?').get(compId) as any;
  return rows.map((r) => {
    const proj = calculateRedistributionN(r.meta_mensal, periodos.map((w) => prod.get(r.meta_id)?.get(w.numero) ?? null));
    return {
      meta_id: r.meta_id,
      competencia_id: compId,
      competencia: comp?.nome ?? compId,
      unit_id: r.unit_id,
      professional_id: r.professional_id,
      periodos,
      unidade: r.unidade,
      cargo: r.cargo,
      profissional: r.profissional,
      populacao: isCargoAcs(r.cbo) ? (r.populacao ?? 'Não informada') : '',
      carga_horaria: r.carga_horaria,
      atividade: r.atividade,
      total_resumo: !!r.total_resumo,
      periodicidade: PERIODO[r.periodicidade] || r.periodicidade,
      meta_ref: r.meta_ref ?? '',
      meta_mensal: r.meta_mensal,
      metas: proj.semanas.map((w) => w.meta),
      prod: proj.semanas.map((w) => w.producao),
      produzido: proj.producaoMensal,
      falta: proj.faltaCumprir,
      pct: proj.cumprimentoPercentual !== null && proj.cumprimentoPercentual !== undefined ? Math.round(proj.cumprimentoPercentual) : null,
    };
  });
}

interface ResumoUnidade { unidade: string; profissionais: number; metas: number; atingidas: number; meta_total: number; produzido: number; falta: number; pct: number }

export function resumoPorUnidade(linhas: LinhaProducao[]): ResumoUnidade[] {
  const mapa = new Map<string, { profs: Set<string>; metas: number; atingidas: number; meta_total: number; produzido: number; falta: number }>();
  for (const l of linhas) {
    if (l.total_resumo) continue;
    const m = mapa.get(l.unidade) ?? { profs: new Set(), metas: 0, atingidas: 0, meta_total: 0, produzido: 0, falta: 0 };
    m.profs.add(l.profissional);
    if (l.meta_mensal > 0) { m.metas++; if (l.falta === 0) m.atingidas++; m.meta_total += l.meta_mensal; m.produzido += l.produzido; m.falta += l.falta; }
    mapa.set(l.unidade, m);
  }
  return [...mapa.entries()].map(([unidade, m]) => ({
    unidade, profissionais: m.profs.size, metas: m.metas, atingidas: m.atingidas, meta_total: m.meta_total, produzido: m.produzido, falta: m.falta,
    pct: m.meta_total > 0 ? Math.min(100, Math.round((m.produzido / m.meta_total) * 100)) : 0,
  }));
}

function competenciaOu404(req: Request, res: Response) {
  const id = String(req.query.competencia_id || '');
  const comp = id ? (db.prepare(`
    SELECT c.*, ct.titulo AS contrato_titulo, ct.numero_processo AS contrato_processo
    FROM competencias c JOIN contracts ct ON ct.id = c.contrato_id WHERE c.id = ?`).get(id) as any) : null;
  if (!comp) { res.status(404).json({ error: 'Competência não encontrada. Selecione uma competência e tente de novo.' }); return null; }
  return comp;
}

const ESTADO: Record<string, string> = { aberta: 'Aberta', em_preparacao: 'Em preparação', encerrada: 'Encerrada' };
const nomeArquivo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_');
const agora = () => new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });

function colunasDetalhe(l: LinhaProducao) {
  return {
    Unidade: l.unidade,
    Cargo: l.cargo,
    Profissional: l.profissional,
    'População vinculada (ACS)': l.populacao,
    'Carga horária': `${l.carga_horaria}h`,
    Atividade: l.total_resumo ? `${l.atividade} (total)` : l.atividade,
    Periodicidade: l.periodicidade,
    'Meta de referência': l.meta_ref,
    'Meta mensal': l.meta_mensal,
    ...Object.fromEntries(l.metas.flatMap((m, i) => [[`Meta semana ${i + 1}`, m], [`Produção semana ${i + 1}`, l.prod[i] ?? '']])),
    'Produzido no mês': l.produzido,
    'Falta cumprir': l.falta,
    'Cumprimento (%)': l.pct ?? '',
  };
}

function larguras(rows: Record<string, any>[]) {
  const keys = Object.keys(rows[0] ?? {});
  return keys.map((k) => ({ wch: Math.min(48, Math.max(k.length, ...rows.map((r) => String(r[k] ?? '').length)) + 2) }));
}

function enviarXlsx(res: Response, wb: XLSX.WorkBook, nome: string) {
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${nome}"`);
  res.send(buf);
}

export function registerExportRoutes(app: Express) {
  // Planilha completa: aba "Resumo" por unidade + aba "Produção" detalhada.
  app.get('/api/export/xlsx', (req, res) => {
    const comp = competenciaOu404(req, res); if (!comp) return;
    const linhas = linhasProducao(comp.id);
    if (!linhas.length) return res.status(404).json({ error: 'Esta competência ainda não tem profissionais vinculados para exportar.' });
    const resumo = resumoPorUnidade(linhas).map((r) => ({
      Unidade: r.unidade, Profissionais: r.profissionais, 'Metas com quota': r.metas, 'Metas atingidas': r.atingidas,
      'Meta total do mês': r.meta_total, 'Produzido': r.produzido, 'Falta cumprir': r.falta, 'Cumprimento (%)': r.pct,
    }));
    const detalhe = linhas.map(colunasDetalhe);
    const wb = XLSX.utils.book_new();
    const wsR = XLSX.utils.json_to_sheet(resumo); wsR['!cols'] = larguras(resumo);
    const wsD = XLSX.utils.json_to_sheet(detalhe); wsD['!cols'] = larguras(detalhe);
    wsD['!autofilter'] = { ref: wsD['!ref']! };
    XLSX.utils.book_append_sheet(wb, wsR, 'Resumo');
    XLSX.utils.book_append_sheet(wb, wsD, 'Produção');
    recordAudit(req, 'EXPORTACAO_PLANILHA', 'COMPETENCIA', comp.id, null, { linhas: linhas.length });
    enviarXlsx(res, wb, `Producao_${nomeArquivo(comp.id)}.xlsx`);
  });

  // CSV (UTF-8 com BOM e ponto e vírgula: abre direto no Excel em português).
  app.get('/api/export/csv', (req, res) => {
    const comp = competenciaOu404(req, res); if (!comp) return;
    const linhas = linhasProducao(comp.id);
    if (!linhas.length) return res.status(404).json({ error: 'Esta competência ainda não tem profissionais vinculados para exportar.' });
    const ws = XLSX.utils.json_to_sheet(linhas.map(colunasDetalhe));
    const csv = '﻿' + XLSX.utils.sheet_to_csv(ws, { FS: ';', RS: '\r\n' });
    recordAudit(req, 'EXPORTACAO_CSV', 'COMPETENCIA', comp.id, null, { linhas: linhas.length });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="Producao_${nomeArquivo(comp.id)}.csv"`);
    res.send(csv);
  });

  // Modelo de lançamento com os profissionais e atividades reais da competência (coluna "Código" identifica a meta).
  app.get('/api/export/template', (req, res) => {
    const comp = competenciaOu404(req, res); if (!comp) return;
    const linhas = linhasProducao(comp.id).filter((l) => !l.total_resumo);
    if (!linhas.length) return res.status(404).json({ error: 'Esta competência ainda não tem profissionais vinculados para gerar o modelo.' });
    const modelo = linhas.map((l) => ({
      'Código (não alterar)': l.meta_id,
      Unidade: l.unidade,
        Profissional: l.profissional,
      Cargo: l.cargo,
      'População vinculada (ACS)': l.populacao === 'Não informada' ? '' : l.populacao,
      Atividade: l.atividade,
      'Meta mensal': l.meta_mensal,
      ...Object.fromEntries(l.prod.map((p, i) => [`Produção S${i + 1}`, p ?? ''])),
    }));
    const instr = [
      { Instruções: `Modelo da competência ${comp.nome} — ${comp.contrato_titulo}.` },
      { Instruções: 'Preencha apenas as colunas "Produção S1" em diante (uma por semana da competência) (e a população vinculada dos ACS, se quiser atualizar).' },
      { Instruções: 'Não altere a coluna "Código": é ela que liga cada linha à meta correta do profissional.' },
      { Instruções: 'Deixe em branco o que ainda não foi lançado (branco é diferente de zero).' },
      { Instruções: 'Depois, envie o arquivo em Importação e exportação > Importar produção.' },
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(modelo); ws['!cols'] = larguras(modelo);
    const wsI = XLSX.utils.json_to_sheet(instr); wsI['!cols'] = [{ wch: 110 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Lançamento');
    XLSX.utils.book_append_sheet(wb, wsI, 'Instruções');
    enviarXlsx(res, wb, `Modelo_Lancamento_${nomeArquivo(comp.id)}.xlsx`);
  });

  // Relatório em PDF: resumo geral, por unidade e detalhamento por profissional.
  app.get('/api/export/pdf', (req, res) => {
    const comp = competenciaOu404(req, res); if (!comp) return;
    const linhas = linhasProducao(comp.id);
    if (!linhas.length) return res.status(404).json({ error: 'Esta competência ainda não tem profissionais vinculados para gerar o relatório.' });
    const resumo = resumoPorUnidade(linhas);
    const tot = resumo.reduce((a, r) => ({ metas: a.metas + r.metas, atingidas: a.atingidas + r.atingidas, meta: a.meta + r.meta_total, prod: a.prod + r.produzido, falta: a.falta + r.falta }), { metas: 0, atingidas: 0, meta: 0, prod: 0, falta: 0 });
    const profs = new Set(linhas.map((l) => l.profissional)).size;
    const pctGeral = tot.meta > 0 ? Math.min(100, Math.round((tot.prod / tot.meta) * 100)) : 0;
    const f = (n: number) => n.toLocaleString('pt-BR');
    const nSem = linhas[0]?.prod.length || 4;

    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36, bufferPages: true, info: { Title: `Acompanhamento de Metas - ${comp.nome}` } });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Relatorio_${nomeArquivo(comp.id)}.pdf"`);
    doc.pipe(res);

    const L = doc.page.margins.left; const W = doc.page.width - L - doc.page.margins.right; const bottom = () => doc.page.height - doc.page.margins.bottom - 18;
    const cor = { texto: '#111111', suave: '#555555', linha: '#CCCCCC', fundo: '#EFEFEF', marca: '#037171' };

    doc.fillColor(cor.marca).font('Helvetica-Bold').fontSize(9).text('PREFEITURA DE UBATUBA · SECRETARIA MUNICIPAL DE SAÚDE', L, 36);
    doc.fillColor(cor.texto).fontSize(20).text('Acompanhamento de Metas', L, 52);
    doc.font('Helvetica').fontSize(10).fillColor(cor.suave)
      .text(`${comp.contrato_titulo} · ${comp.contrato_processo}`, L, 78)
      .text(`Competência: ${comp.nome} (${ESTADO[comp.estado] || comp.estado}) · Gerado em ${agora()}`, L, 92);

    // Indicadores
    const kp = [['Profissionais', f(profs)], ['Metas atingidas', `${tot.atingidas} de ${tot.metas}`], ['Meta do mês', f(tot.meta)], ['Produzido', f(tot.prod)], ['Cumprimento geral', `${pctGeral}%`]];
    const kw = W / kp.length; let ky = 116;
    kp.forEach(([t, v], i) => {
      const x = L + i * kw;
      doc.roundedRect(x + 2, ky, kw - 4, 46, 4).fillAndStroke(cor.fundo, cor.linha);
      doc.fillColor(cor.suave).font('Helvetica').fontSize(8).text(t.toUpperCase(), x + 10, ky + 8, { width: kw - 20 });
      doc.fillColor(cor.texto).font('Helvetica-Bold').fontSize(15).text(v, x + 10, ky + 22, { width: kw - 20 });
    });

    // Tabela genérica com quebra de página
    const tabela = (titulo: string, cols: { t: string; w: number; a?: 'right' | 'left' | 'center' }[], dados: (string | number)[][], y0: number) => {
      let y = y0;
      const cab = () => {
        doc.rect(L, y, W, 18).fill(cor.fundo);
        let x = L; doc.fillColor(cor.texto).font('Helvetica-Bold').fontSize(8);
        cols.forEach((c) => { doc.text(c.t, x + 4, y + 5, { width: c.w * W - 8, align: c.a || 'left' }); x += c.w * W; });
        y += 18;
      };
      if (y + 60 > bottom()) { doc.addPage(); y = 36; }
      doc.fillColor(cor.marca).font('Helvetica-Bold').fontSize(12).text(titulo, L, y); y += 20;
      cab();
      for (const row of dados) {
        const alturas = row.map((v, i) => doc.font('Helvetica').fontSize(8).heightOfString(String(v), { width: cols[i].w * W - 8 }));
        const h = Math.max(...alturas) + 8;
        if (y + h > bottom()) { doc.addPage(); y = 36; cab(); }
        let x = L; doc.fillColor(cor.texto).font('Helvetica').fontSize(8);
        row.forEach((v, i) => { doc.text(String(v), x + 4, y + 4, { width: cols[i].w * W - 8, align: cols[i].a || 'left' }); x += cols[i].w * W; });
        doc.moveTo(L, y + h).lineTo(L + W, y + h).lineWidth(0.5).strokeColor(cor.linha).stroke();
        y += h;
      }
      return y + 16;
    };

    let y = tabela('Resumo por unidade', [
      { t: 'Unidade', w: 0.34 }, { t: 'Profissionais', w: 0.1, a: 'right' }, { t: 'Metas atingidas', w: 0.14, a: 'right' },
      { t: 'Meta do mês', w: 0.12, a: 'right' }, { t: 'Produzido', w: 0.12, a: 'right' }, { t: 'Falta cumprir', w: 0.1, a: 'right' }, { t: 'Cumprimento', w: 0.08, a: 'right' },
    ], resumo.map((r) => [r.unidade, r.profissionais, `${r.atingidas}/${r.metas}`, f(r.meta_total), f(r.produzido), f(r.falta), `${r.pct}%`]), 180);

    tabela('Detalhamento por profissional', [
      { t: 'Unidade', w: 0.15 }, { t: 'Profissional', w: 0.17 }, { t: 'Cargo', w: 0.13 }, { t: 'Atividade', w: 0.25 },
      { t: 'Meta', w: 0.06, a: 'right' }, ...Array.from({ length: nSem }, (_, i) => ({ t: `S${i + 1}`, w: 0.2 / nSem, a: 'right' as const })), { t: '%', w: 0.04, a: 'right' },
    ], linhas.filter((l) => !l.total_resumo).map((l) => [l.unidade, l.profissional, l.cargo, l.atividade, l.meta_mensal,
      ...l.prod.map((p) => (p === null ? '–' : p)), l.pct === null ? '–' : `${l.pct}%`]), y);

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.fillColor(cor.suave).font('Helvetica').fontSize(8)
        .text(`Meta Auditoria · ${comp.nome} · Página ${i + 1} de ${range.count}`, L, doc.page.height - 30, { width: W, align: 'center', lineBreak: false });
    }
    recordAudit(req, 'EXPORTACAO_PDF', 'COMPETENCIA', comp.id, null, { linhas: linhas.length });
    doc.end();
  });
}
