import { useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, FileSpreadsheet, FileText, FileType2, ClipboardList, Upload, CheckCircle2 } from 'lucide-react';
import type { Competencia, User } from '../types';
import { api, baixarArquivo } from '../services/api';
import { casarLinhas, lerLinha, type AlvoMeta, type LinhaImportacao, type ResultadoImportacao } from '../domain/importacao';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Table, Th, Td } from '../ui/Table';
import type { LucideIcon } from 'lucide-react';

interface Props { competencia: Competencia; currentUser: User | null; onRefreshQuadro: () => void }

const EXPORTACOES: { id: string; titulo: string; texto: string; icone: LucideIcon; url: string; arquivo: string; rotulo: string }[] = [
  { id: 'xlsx', titulo: 'Planilha Excel', texto: 'Duas abas: resumo por unidade e produção detalhada, com filtros e colunas ajustadas.', icone: FileSpreadsheet, url: '/api/export/xlsx', arquivo: 'Producao.xlsx', rotulo: 'Baixar Excel (.xlsx)' },
  { id: 'pdf', titulo: 'Relatório em PDF', texto: 'Documento pronto para imprimir ou anexar em processo, com indicadores e quadros.', icone: FileText, url: '/api/export/pdf', arquivo: 'Relatorio.pdf', rotulo: 'Baixar PDF' },
  { id: 'csv', titulo: 'Arquivo CSV', texto: 'Dados em texto simples (separado por ponto e vírgula) para outros sistemas.', icone: FileType2, url: '/api/export/csv', arquivo: 'Producao.csv', rotulo: 'Baixar CSV' },
  { id: 'template', titulo: 'Modelo de lançamento', texto: 'Planilha já preenchida com os profissionais e atividades da competência, só falta lançar a produção.', icone: ClipboardList, url: '/api/export/template', arquivo: 'Modelo.xlsx', rotulo: 'Baixar modelo' },
];

export function ImportExportView({ competencia, onRefreshQuadro }: Props) {
  const [baixando, setBaixando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tom: 'ok' | 'erro'; msg: string } | null>(null);

  const [arquivo, setArquivo] = useState<File | null>(null);
  const [linhas, setLinhas] = useState<LinhaImportacao[]>([]);
  const [resultado, setResultado] = useState<ResultadoImportacao | null>(null);
  const [alvos, setAlvos] = useState<AlvoMeta[]>([]);
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [msgImport, setMsgImport] = useState<{ tom: 'ok' | 'erro'; msg: string } | null>(null);

  const encerrada = competencia.estado === 'encerrada';

  const baixar = async (e: (typeof EXPORTACOES)[number]) => {
    setBaixando(e.id); setAviso(null);
    try {
      const nome = await baixarArquivo(`${e.url}?competencia_id=${encodeURIComponent(competencia.id)}`, e.arquivo);
      setAviso({ tom: 'ok', msg: `Arquivo gerado: ${nome}` });
    } catch (err: any) { setAviso({ tom: 'erro', msg: err.message }); }
    finally { setBaixando(null); }
  };

  const escolherArquivo = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0]; ev.target.value = '';
    if (!f) return;
    setArquivo(f); setMsgImport(null); setLinhas([]); setResultado(null); setLendo(true);
    try {
      const buf = await f.arrayBuffer();
      // CSV: decodifica como UTF-8 (sem BOM) e lê tudo como texto, preservando acentos e zeros do CNES.
      const wb = /\.csv$/i.test(f.name)
        ? XLSX.read(new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, ''), { type: 'string', raw: true })
        : XLSX.read(buf, { type: 'array' });
      const nomeAba = wb.SheetNames.find((n) => /lan[cç]amento/i.test(n)) || wb.SheetNames[0];
      const brutas = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[nomeAba], { defval: '' });
      if (!brutas.length) throw new Error('O arquivo está vazio ou não tem linhas de dados.');
      const quadro = await api.getQuadro(competencia.id);
      const lidas = brutas.map((r, i) => lerLinha(r, i, quadro.semanas.length));
      const lista: AlvoMeta[] = [];
      for (const u of quadro.unidades) for (const c of u.cargos) for (const p of c.profissionais) for (const a of p.atividades)
        lista.push({ meta_id: a.id, vinculo_id: p.vinculo_id, profissional: p.nome_completo, unidade: u.nome, atividade: a.descricao_atividade, is_acs: p.is_acs, cnes: u.cnes ?? undefined, cbo: c.cargo_cbo ?? undefined });
      setAlvos(lista); setLinhas(lidas); setResultado(casarLinhas(lidas, lista));
    } catch (err: any) {
      setMsgImport({ tom: 'erro', msg: err.message || 'Não foi possível ler o arquivo. Use o modelo de lançamento em .xlsx.' });
      setArquivo(null);
    } finally { setLendo(false); }
  };

  const comErro = linhas.filter((l) => l.erros.length);
  const porMotivo: Record<string, LinhaImportacao[]> = {};
  for (const l of resultado?.semCorrespondencia ?? []) (porMotivo[resultado!.motivos[l.linha] || 'sem correspondência'] ||= []).push(l);
  const naoCasadas = new Set((resultado?.semCorrespondencia ?? []).map((l) => l.linha));
  const infoDemanda = linhas.filter((l) => !l.erros.length && !naoCasadas.has(l.linha) && /demanda espont/i.test(l.atividade) && (l.deCidZ760Z01 !== undefined || l.deCiapA98 !== undefined));
  const somaCid = infoDemanda.reduce((t, l) => t + (l.deCidZ760Z01 ?? 0), 0);
  const somaCiap = infoDemanda.reduce((t, l) => t + (l.deCiapA98 ?? 0), 0);
  const podeGravar = !!resultado && !encerrada && resultado.updates.length + resultado.populacoes.length > 0 && !gravando;

  const gravar = async () => {
    if (!resultado) return;
    setGravando(true); setMsgImport(null);
    try {
      for (const p of resultado.populacoes) await api.saveAcsPopulacao(p.vinculo_id, competencia.id, p.populacao);
      if (resultado.updates.length) await api.saveProducaoBatch(competencia.id, resultado.updates);
      setMsgImport({ tom: 'ok', msg: `Importação concluída: ${resultado.casadas} linha(s) aplicadas, ${resultado.updates.length} valor(es) semanais e ${resultado.populacoes.length} população(ões) gravados.` });
      setArquivo(null); setLinhas([]); setResultado(null);
      onRefreshQuadro();
    } catch (err: any) { setMsgImport({ tom: 'erro', msg: err.message || 'Erro ao gravar a importação.' }); }
    finally { setGravando(false); }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card title="Exportar documentos" subtitle={`Competência ${competencia.nome}${competencia.contrato_titulo ? ` · ${competencia.contrato_titulo}` : ''}`}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {EXPORTACOES.map((e) => {
            const I = e.icone;
            return (
              <div key={e.id} className="border border-line rounded-lg p-4 flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 shrink-0 rounded-md bg-accent-soft text-accent-ink flex items-center justify-center"><I className="w-5 h-5" /></span>
                  <div><h3 className="text-body-strong text-ink">{e.titulo}</h3><p className="text-caption text-ink-muted">{e.texto}</p></div>
                </div>
                <div><Button variant="secondary" icon={Download} disabled={baixando !== null} onClick={() => baixar(e)}>{baixando === e.id ? 'Gerando…' : e.rotulo}</Button></div>
              </div>
            );
          })}
        </div>
        {aviso ? <p role={aviso.tom === 'erro' ? 'alert' : 'status'} className={`mt-4 text-body ${aviso.tom === 'erro' ? 'text-danger' : 'text-success'}`}>{aviso.msg}</p> : null}
      </Card>

      <Card title="Importar produção" subtitle="Envie o modelo de lançamento preenchido ou o CSV do PEC (semana_1, semana_2…). Você confere tudo antes de gravar.">
        {encerrada ? <p className="text-body text-warning mb-3">Esta competência está encerrada: a importação está bloqueada.</p> : null}
        <label className={`inline-flex items-center gap-2 px-4 h-10 rounded-full border border-line bg-surface font-semibold text-ink ${encerrada ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-surface-sunken'}`}>
          <Upload className="w-4 h-4" /> {lendo ? 'Lendo arquivo…' : 'Escolher planilha (.xlsx, .xls ou .csv)'}
          <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" disabled={encerrada || lendo} onChange={escolherArquivo} />
        </label>
        {arquivo ? <span className="ml-3 text-caption text-ink-muted">{arquivo.name}</span> : null}
        {msgImport ? <p role={msgImport.tom === 'erro' ? 'alert' : 'status'} className={`mt-4 text-body flex items-center gap-2 ${msgImport.tom === 'erro' ? 'text-danger' : 'text-success'}`}>{msgImport.tom === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : null}{msgImport.msg}</p> : null}

        {resultado ? (
          <div className="mt-5 flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone="success">{resultado.casadas} linha(s) reconhecidas</Badge>
              <Badge tone="neutral" icon={false}>{resultado.updates.length} valor(es) semanais</Badge>
              {resultado.semCorrespondencia.length ? <Badge tone="warning">{resultado.semCorrespondencia.length} sem correspondência</Badge> : null}
              {comErro.length ? <Badge tone="danger">{comErro.length} com erro</Badge> : null}
            </div>
            {comErro.length ? (
              <Table>
                <thead><tr><Th>Linha</Th><Th>Profissional / atividade</Th><Th>Problema</Th></tr></thead>
                <tbody>
                  {comErro.slice(0, 30).map((l) => (
                    <tr key={l.linha}><Td>{l.linha}</Td><Td>{l.profissional || l.codigo}{l.atividade ? ` · ${l.atividade}` : ''}</Td><Td>{l.erros.join(' ')}</Td></tr>
                  ))}
                </tbody>
              </Table>
            ) : null}
            {Object.entries(porMotivo).map(([motivo, ls]) => (
              <div key={motivo} className="flex flex-col gap-2">
                <h4 className="text-body-strong text-ink">Não casadas: {motivo} ({ls.length})</h4>
                <Table>
                  <thead><tr><Th>Linha</Th><Th>Unidade</Th><Th>CNES</Th><Th>Profissional</Th><Th>Cargo (CBO)</Th><Th>Atividade</Th></tr></thead>
                  <tbody>
                    {ls.slice(0, 30).map((l) => (
                      <tr key={l.linha}><Td>{l.linha}</Td><Td>{l.unidade}</Td><Td>{l.cnes}</Td><Td>{l.profissional || l.codigo}</Td><Td>{l.cbo}</Td><Td>{l.atividade}</Td></tr>
                    ))}
                  </tbody>
                </Table>
                {ls.length > 30 ? <p className="text-caption text-ink-muted">Mostrando 30 de {ls.length}.</p> : null}
              </div>
            ))}
            {infoDemanda.length ? (
              <div className="flex flex-col gap-2">
                <h4 className="text-body-strong text-ink">Demanda espontânea: apenas informativo (não gravado)</h4>
                <p className="text-caption text-ink-muted">{infoDemanda.length} linha(s) · de_cid_z760_z01: {somaCid} · de_ciap_a98: {somaCiap}</p>
                <Table>
                  <thead><tr><Th>Profissional</Th><Th>Unidade</Th><Th>de_cid_z760_z01</Th><Th>de_ciap_a98</Th></tr></thead>
                  <tbody>
                    {infoDemanda.slice(0, 30).map((l) => (
                      <tr key={l.linha}><Td>{l.profissional}</Td><Td>{l.unidade}</Td><Td>{l.deCidZ760Z01 ?? 0}</Td><Td>{l.deCiapA98 ?? 0}</Td></tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button icon={CheckCircle2} disabled={!podeGravar} onClick={gravar}>{gravando ? 'Gravando…' : 'Gravar produção importada'}</Button>
              <Button variant="secondary" onClick={() => { setArquivo(null); setLinhas([]); setResultado(null); }}>Cancelar</Button>
            </div>
            <p className="text-caption text-ink-muted">Linhas com erro ou sem correspondência são ignoradas; as demais são gravadas. Células em branco não alteram nada. Linhas repetidas para a mesma meta são somadas.</p>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
