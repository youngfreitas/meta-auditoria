import path from 'path';
import { fileURLToPath } from 'url';
import type { Express, Response } from 'express';
import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';
import { db } from './db';
import { recordAudit } from './routes-auth';
import { linhasProducao, type FiltroLinhas, type LinhaProducao } from './exportacao';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.join(AQUI, 'assets');
const COR = { marca: '#00B9AE', marcaEscura: '#037171', texto: '#0F2D2D', suave: '#5B7070', linha: '#D5E3E2', fundo: '#EAF6F5', zebra: '#F6FBFB', branco: '#FFFFFF' };
const nomeArquivo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_');
const agora = () => new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
const fmtData = (d: string) => d.split('-').reverse().slice(0, 2).join('/');

export interface PedidoExportacao extends FiltroLinhas {
  competencia_ids: string[];
  semanas: number[];
  unidade_ids: string[];
  equipe_ids: string[];
  professional_ids: string[];
  formato: 'pdf' | 'csv';
}

/** Linha já recortada nas semanas escolhidas: totais valem só para elas. */
export interface LinhaRecortada extends LinhaProducao {
  /** Índice (0-based) das semanas exibidas, por número de semana. */
  colunas: { numero: number; meta: number | null; prod: number | null }[];
}

export function recortarSemanas(l: LinhaProducao, selecionadas: number[]): LinhaRecortada {
  const colunas = l.prod.map((p, i) => ({ numero: i + 1, meta: l.metas[i] ?? null, prod: p })).filter((c) => selecionadas.includes(c.numero));
  const produzido = colunas.reduce((a, c) => a + (c.prod ?? 0), 0);
  const metaSel = colunas.reduce((a, c) => a + (c.meta ?? 0), 0);
  const todas = colunas.length === l.prod.length;
  const metaRef = todas ? l.meta_mensal : metaSel;
  return {
    ...l, colunas,
    meta_mensal: metaRef,
    produzido,
    falta: Math.max(metaRef - produzido, 0),
    pct: metaRef > 0 ? Math.round((produzido / metaRef) * 100) : null,
  };
}

function coletar(p: PedidoExportacao): { linhas: LinhaRecortada[]; competencias: any[] } {
  const competencias = p.competencia_ids.map((id) => db.prepare('SELECT * FROM competencias WHERE id = ?').get(id) as any);
  const linhas: LinhaRecortada[] = [];
  for (const c of competencias) {
    for (const l of linhasProducao(c.id, p)) {
      if (l.total_resumo) continue;
      const linha = recortarSemanas(l, p.semanas);
      if (linha.colunas.length) linhas.push(linha);
    }
  }
  return { linhas, competencias };
}

export function validarPedido(b: any): { erro?: string; pedido?: PedidoExportacao } {
  const lista = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  const competencia_ids = lista(b?.competencia_ids);
  if (!competencia_ids.length) return { erro: 'Escolha ao menos uma competência.' };
  for (const id of competencia_ids) if (!db.prepare('SELECT 1 FROM competencias WHERE id = ?').get(id)) return { erro: 'Competência não encontrada.' };
  const semanas = (Array.isArray(b?.semanas) ? b.semanas : []).map(Number).filter((n: number) => Number.isInteger(n) && n >= 1);
  if (!semanas.length) return { erro: 'Escolha ao menos uma semana.' };
  if (b?.formato !== 'pdf' && b?.formato !== 'csv') return { erro: 'Formato inválido: use PDF ou CSV.' };
  const lote_id = typeof b.lote_id === 'string' && b.lote_id ? b.lote_id : undefined;
  if (lote_id && !db.prepare('SELECT 1 FROM contract_lots WHERE id = ?').get(lote_id)) return { erro: 'Lote não encontrado.' };
  return { pedido: {
    competencia_ids, semanas: [...new Set<number>(semanas)].sort((a, c) => a - c), lote_id,
    unidade_ids: lista(b.unidade_ids), equipe_ids: lista(b.equipe_ids), professional_ids: lista(b.professional_ids), formato: b.formato,
  } };
}

function descreverFiltros(p: PedidoExportacao, competencias: any[]): string[] {
  const nome = (sql: string, ids: string[]) => ids.map((i) => (db.prepare(sql).get(i) as any)?.nome).filter(Boolean).join(', ');
  return [
    `Competência(s): ${competencias.map((c) => c.nome).join(', ')}`,
    `Semanas: ${p.semanas.map((n) => `S${n}`).join(', ')}`,
    `Unidades: ${p.unidade_ids.length ? nome('SELECT nome FROM units WHERE id = ?', p.unidade_ids) : p.lote_id ? 'todas do lote' : 'todas'}`,
    `Equipes: ${p.equipe_ids.length ? nome('SELECT nome FROM teams WHERE id = ?', p.equipe_ids) : 'todas'}`,
    `Profissionais: ${p.professional_ids.length ? nome('SELECT nome_completo AS nome FROM professionals WHERE id = ?', p.professional_ids) : 'todos'}`,
  ];
}

function csv(res: Response, linhas: LinhaRecortada[], p: PedidoExportacao, nomeBase: string) {
  const numeros = [...new Set(linhas.flatMap((l) => l.colunas.map((c) => c.numero)))].sort((a, b) => a - b);
  const multi = new Set(linhas.map((l) => l.competencia_id)).size > 1;
  const linhasCsv = linhas.map((l) => {
    const o: Record<string, string | number> = {
      Competência: l.competencia, Unidade: l.unidade, Cargo: l.cargo, Profissional: l.profissional,
      'População vinculada (ACS)': l.populacao, 'Carga horária': `${l.carga_horaria}h`, Atividade: l.atividade,
      Periodicidade: l.periodicidade, 'Meta de referência': l.meta_ref, 'Meta (período selecionado)': l.meta_mensal,
    };
    for (const n of numeros) {
      const c = l.colunas.find((x) => x.numero === n);
      const per = l.periodos.find((x) => x.numero === n);
      const rot = per && !multi ? ` (${fmtData(per.data_inicio)} a ${fmtData(per.data_fim)})` : '';
      o[`Meta semana ${n}${rot}`] = c?.meta ?? '';
      o[`Produção semana ${n}${rot}`] = c?.prod ?? '';
    }
    o['Produzido (período selecionado)'] = l.produzido; o['Falta cumprir'] = l.falta; o['Cumprimento (%)'] = l.pct ?? '';
    return o;
  });
  const ws = XLSX.utils.json_to_sheet(linhasCsv);
  const texto = '﻿' + XLSX.utils.sheet_to_csv(ws, { FS: ';', RS: '\r\n' });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${nomeBase}.csv"`);
  res.send(texto);
}

function pdf(res: Response, linhas: LinhaRecortada[], competencias: any[], p: PedidoExportacao, nomeBase: string) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32, bufferPages: true, info: { Title: `Produção por semana - ${competencias.map((c) => c.nome).join(', ')}` } });
  doc.registerFont('Titulo', path.join(ASSETS, 'fonts/FunnelDisplay-700.ttf'));
  doc.registerFont('Texto', path.join(ASSETS, 'fonts/Inter-400.ttf'));
  doc.registerFont('TextoForte', path.join(ASSETS, 'fonts/Inter-600.ttf'));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${nomeBase}.pdf"`);
  doc.pipe(res);

  const L = doc.page.margins.left;
  const W = doc.page.width - L - doc.page.margins.right;
  const limite = () => doc.page.height - doc.page.margins.bottom - 22;
  const multi = competencias.length > 1;
  const numeros = [...new Set(linhas.flatMap((l) => l.colunas.map((c) => c.numero)))].sort((a, b) => a - b);

  // Cabeçalho: logos, título e filtros
  const cabecalho = () => {
    doc.rect(0, 0, doc.page.width, 6).fill(COR.marca);
    doc.image(path.join(ASSETS, 'logo-horizontal.png'), L, 20, { height: 40 });
    doc.image(path.join(ASSETS, 'prefeitura-ubatuba.png'), doc.page.width - doc.page.margins.right - 48, 18, { height: 42 });
    doc.fillColor(COR.suave).font('TextoForte').fontSize(8).text('PREFEITURA DE UBATUBA · SECRETARIA MUNICIPAL DE SAÚDE', L + 150, 26, { width: W - 210, align: 'right' });
    doc.fillColor(COR.marcaEscura).font('Titulo').fontSize(18).text('Produção por semana', L, 70);
    doc.fillColor(COR.suave).font('Texto').fontSize(8.5).text(`Gerado em ${agora()}`, L, 92);
  };
  cabecalho();
  let y = 108;
  doc.fillColor(COR.texto).font('Texto').fontSize(8.5);
  for (const f of descreverFiltros(p, competencias)) { doc.text(f, L, y, { width: W }); y = doc.y + 1; }
  y += 8;

  // Indicadores
  const tot = linhas.reduce((a, l) => ({ meta: a.meta + l.meta_mensal, prod: a.prod + l.produzido }), { meta: 0, prod: 0 });
  const profs = new Set(linhas.map((l) => l.professional_id)).size;
  const pct = tot.meta > 0 ? Math.min(100, Math.round((tot.prod / tot.meta) * 100)) : 0;
  const f = (n: number) => n.toLocaleString('pt-BR');
  const kp: [string, string][] = [['Profissionais', f(profs)], ['Meta do período', f(tot.meta)], ['Produzido', f(tot.prod)], ['Cumprimento', `${pct}%`]];
  const kw = W / kp.length;
  kp.forEach(([t, v], i) => {
    const x = L + i * kw;
    doc.roundedRect(x + 2, y, kw - 4, 44, 6).fillAndStroke(COR.fundo, COR.linha);
    doc.fillColor(COR.suave).font('TextoForte').fontSize(7.5).text(t.toUpperCase(), x + 12, y + 8, { width: kw - 24 });
    doc.fillColor(COR.marcaEscura).font('Titulo').fontSize(16).text(v, x + 12, y + 20, { width: kw - 24 });
  });
  y += 58;

  // Tabela
  const wSem = 0.045;
  const cols: { t: string; w: number; a: 'left' | 'right' | 'center' }[] = [
    ...(multi ? [{ t: 'Competência', w: 0.07, a: 'left' as const }] : []),
    { t: 'Unidade', w: 0.13, a: 'left' }, { t: 'Profissional', w: 0.14, a: 'left' }, { t: 'Cargo', w: 0.1, a: 'left' }, { t: 'Atividade', w: 0.2, a: 'left' },
    { t: 'Meta', w: 0.05, a: 'right' },
    ...numeros.map((n) => ({ t: `S${n}`, w: wSem, a: 'right' as const })),
    { t: 'Prod.', w: 0.05, a: 'right' }, { t: '%', w: 0.04, a: 'right' },
  ];
  const soma = cols.reduce((a, c) => a + c.w, 0);
  cols.forEach((c) => { c.w = c.w / soma; });
  const legendaSemanas = !multi && competencias[0]
    ? numeros.map((n) => { const per = linhas[0]?.periodos.find((x) => x.numero === n); return per ? `S${n}: ${fmtData(per.data_inicio)}–${fmtData(per.data_fim)}` : `S${n}`; }).join('  ·  ')
    : '';

  const cab = () => {
    doc.rect(L, y, W, 20).fill(COR.marcaEscura);
    let x = L; doc.fillColor(COR.branco).font('TextoForte').fontSize(7.5);
    cols.forEach((c) => { doc.text(c.t, x + 4, y + 6, { width: c.w * W - 8, align: c.a, lineBreak: false }); x += c.w * W; });
    y += 20;
  };
  if (legendaSemanas) { doc.fillColor(COR.suave).font('Texto').fontSize(8).text(legendaSemanas, L, y - 2, { width: W }); y = doc.y + 6; }
  cab();
  linhas.forEach((l, idx) => {
    const cel: string[] = [
      ...(multi ? [l.competencia] : []), l.unidade, l.profissional, l.cargo, l.atividade, f(l.meta_mensal),
      ...numeros.map((n) => { const c = l.colunas.find((x) => x.numero === n); return c ? (c.prod === null ? '–' : String(c.prod)) : ''; }),
      f(l.produzido), l.pct === null ? '–' : `${l.pct}%`,
    ];
    doc.font('Texto').fontSize(7.5);
    const h = Math.max(...cel.map((v, i) => doc.heightOfString(v, { width: cols[i].w * W - 8 }))) + 8;
    if (y + h > limite()) { doc.addPage(); cabecalho(); y = 108; cab(); }
    if (idx % 2) doc.rect(L, y, W, h).fill(COR.zebra);
    let x = L; doc.fillColor(COR.texto).font('Texto').fontSize(7.5);
    cel.forEach((v, i) => { doc.text(v, x + 4, y + 4, { width: cols[i].w * W - 8, align: cols[i].a }); x += cols[i].w * W; });
    doc.moveTo(L, y + h).lineTo(L + W, y + h).lineWidth(0.4).strokeColor(COR.linha).stroke();
    y += h;
  });
  if (!linhas.length) { doc.fillColor(COR.suave).font('Texto').fontSize(10).text('Nenhum lançamento para os filtros escolhidos.', L, y + 12); }

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    doc.fillColor(COR.suave).font('Texto').fontSize(7.5)
      .text(`Meta Auditoria · Página ${i + 1} de ${range.count}`, L, doc.page.height - 26, { width: W, align: 'center', lineBreak: false });
  }
  doc.end();
}

export function registerExportacaoFiltrada(app: Express) {
  app.post('/api/export/producao', (req, res) => {
    const v = validarPedido(req.body);
    if (v.erro) return res.status(400).json({ error: v.erro });
    const pedido = v.pedido!;
    const { linhas, competencias } = coletar(pedido);
    if (!linhas.length) return res.status(404).json({ error: 'Nenhum lançamento encontrado para os filtros escolhidos.' });
    const nomeBase = `Producao_${nomeArquivo(competencias.map((c) => c.id).join('_'))}`;
    recordAudit(req, pedido.formato === 'pdf' ? 'EXPORTACAO_PDF_FILTRADA' : 'EXPORTACAO_CSV_FILTRADA', 'COMPETENCIA', pedido.competencia_ids.join(','), null,
      { linhas: linhas.length, semanas: pedido.semanas, unidades: pedido.unidade_ids.length, equipes: pedido.equipe_ids.length, profissionais: pedido.professional_ids.length });
    if (pedido.equipe_ids.length) res.setHeader('X-Meta-Filtro-Equipes', 'aplicado');
    if (pedido.formato === 'csv') return csv(res, linhas, pedido, nomeBase);
    pdf(res, linhas, competencias, pedido, nomeBase);
  });
}
