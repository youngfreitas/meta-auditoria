import { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { Upload, CheckCircle2, Download, Search } from 'lucide-react';
import type { Competencia, User } from '../types';
import { api, type RegistroImportacao } from '../services/api';
import { impressaoDoArquivo } from '../domain/impressaoArquivo';
import { fmtDataHora } from '../lib/format';
import { casarLinhas, lerLinha, type AlvoMeta, type LinhaImportacao, type ResultadoImportacao } from '../domain/importacao';
import { modoSugerido, montarRevisao, ROTULO_MODO, updatesDaMeta, type InfoMeta, type MetaRevisao, type Modo, type Nivel, type Periodo } from '../domain/importacaoRevisao';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input, Select } from '../ui/Input';
import { Tabs } from '../ui/Tabs';
import { ConfirmDialog } from '../ui/Modal';
import { Table, Th, Td } from '../ui/Table';
import { Paginacao, paginar } from '../ui/Paginacao';
import { RevisaoMeta } from './importacao/RevisaoMeta';

interface Props { competencia: Competencia; currentUser: User | null; onRefreshQuadro: () => void }

interface Populacao { vinculo_id: string; profissional: string; unidade: string; atual: number | null; arquivo: number }
interface Analise { anteriores: RegistroImportacao[]; resultado: ResultadoImportacao; linhas: LinhaImportacao[]; metas: MetaRevisao[]; periodos: Periodo[]; populacoes: Populacao[] }
interface Decisao { modo: Modo; aprovada: boolean }

type Filtro = 'todas' | 'critico' | 'atencao' | 'divergente' | 'nova' | 'igual' | 'pendente' | 'aprovada';
const ROTULO_FILTRO: Record<Filtro, string> = {
  todas: 'Todas as metas', critico: 'Com apontamento crítico', atencao: 'Com ponto de atenção', divergente: 'Divergentes',
  nova: 'Dados novos', igual: 'Já iguais', pendente: 'Ainda não aprovadas', aprovada: 'Aprovadas',
};
const POR_PAGINA = 10;
const LINHAS_POR_PAGINA = 25;
const temNivel = (m: MetaRevisao, nivel: Nivel) => m.apontamentos.some((a) => a.nivel === nivel);
const passa = (m: MetaRevisao, filtro: Filtro, aprovada: boolean) => {
  if (filtro === 'todas') return true;
  if (filtro === 'critico' || filtro === 'atencao') return temNivel(m, filtro);
  if (filtro === 'pendente' || filtro === 'aprovada') return aprovada === (filtro === 'aprovada');
  return m.status === filtro;
};

/** Lê o quadro atual da competência e cruza com as linhas do arquivo. */
async function analisar(competenciaId: string, lerLinhas: (semanas: number) => LinhaImportacao[], impressao: string): Promise<Analise> {
  const [quadro, registros] = await Promise.all([api.getQuadro(competenciaId), api.getImportacoes(competenciaId, impressao)]);
  const anteriores = registros.filter((r) => r.impressao === impressao);
  const linhas = lerLinhas(quadro.semanas.length);
  const atuais = new Map<string, number>();
  const metas = new Map<string, InfoMeta>();
  const alvos: AlvoMeta[] = [];
  const vinculos = new Map<string, Omit<Populacao, 'arquivo' | 'vinculo_id'>>();
  for (const u of quadro.unidades) for (const c of u.cargos) for (const p of c.profissionais) {
    vinculos.set(p.vinculo_id, { profissional: p.nome_completo, unidade: u.nome, atual: p.acs_populacao ?? null });
    for (const a of p.atividades) {
      for (const s of a.semanas) if (s.producao !== null && s.producao !== undefined) atuais.set(`${a.id}|${s.numero}`, s.producao);
      const emulti = u.servico_plano === 'EMULTI';
      metas.set(a.id, { profissional: p.nome_completo, unidade: u.nome, atividade: a.descricao_atividade, metaMensal: a.meta_mensal, emulti, resumo: a.is_total_resumo === 1 });
      alvos.push({ meta_id: a.id, vinculo_id: p.vinculo_id, profissional: p.nome_completo, unidade: u.nome, atividade: a.descricao_atividade, is_acs: p.is_acs, cnes: u.cnes ?? undefined, cbo: c.cargo_cbo ?? undefined, emulti });
    }
  }
  const resultado = casarLinhas(linhas, alvos);
  const populacoes = resultado.populacoes
    .map((p) => ({ ...vinculos.get(p.vinculo_id)!, vinculo_id: p.vinculo_id, arquivo: p.populacao }))
    .filter((p) => p.atual !== p.arquivo);
  const hoje = new Date().toLocaleDateString('sv-SE');
  const revisao = montarRevisao(resultado.updates, atuais, metas, resultado.origens, quadro.semanas, hoje);
  // Metas que este mesmo arquivo já gravou nesta competência ganham um alerta próprio.
  for (const m of revisao) {
    const r = anteriores.find((x) => x.competencia_id === competenciaId && x.metas.some((y) => y.meta_id === m.meta_id));
    if (r) m.apontamentos.unshift({ codigo: 'ja_importado', nivel: 'critico', texto: `Este arquivo já foi gravado nesta meta em ${fmtDataHora(r.criada_em)}. Somar duplicaria a produção.` });
  }
  return { anteriores, resultado, linhas, populacoes, periodos: quadro.semanas, metas: revisao };
}

/** Apontamentos sobre o arquivo como um todo. */
function apontamentosGerais(a: Analise, competencia: string): { nivel: Nivel; texto: string }[] {
  const res: { nivel: Nivel; texto: string }[] = [];
  for (const r of a.anteriores) {
    res.push({ nivel: 'critico', texto: `Arquivo já importado em ${fmtDataHora(r.criada_em)} por ${r.usuario_nome}, na competência ${r.competencia_nome ?? r.competencia_id}, como "${r.arquivo_nome}" (${r.valores} valor(es) gravados).` });
  }
  const total = a.metas.length;
  const iguais = a.metas.filter((m) => m.status === 'igual').length;
  const divergentes = a.metas.filter((m) => m.status === 'divergente').length;
  const criticas = a.metas.filter((m) => temNivel(m, 'critico')).length;
  const fora = a.resultado.semCorrespondencia.length + a.linhas.filter((l) => l.erros.length).length;
  if (!total) res.push({ nivel: 'critico', texto: 'Nenhuma linha do arquivo corresponde a uma meta desta competência. Confira o mês selecionado e o arquivo.' });
  if (a.linhas.some((l) => l.pec)) res.push({ nivel: 'info', texto: `O CSV do PEC não informa o mês. Confirme que ele é de ${competencia}.` });
  if (total && iguais / total >= 0.5) res.push({ nivel: 'atencao', texto: `${iguais} de ${total} metas já estão iguais ao arquivo: ele pode ter sido importado antes. Somar duplicaria a produção.` });
  if (total && divergentes / total >= 0.3) res.push({ nivel: 'atencao', texto: `${divergentes} de ${total} metas divergem do lançado. Confira se o mês é o correto antes de substituir.` });
  if (criticas) res.push({ nivel: 'critico', texto: `${criticas} meta(s) com apontamento crítico. Revise uma a uma.` });
  const semCnes = a.resultado.unidadesSemCnes;
  if (semCnes.length) res.push({ nivel: 'atencao', texto: `${semCnes.length} unidade(s) sem CNES cadastrado foram reconhecidas só pelo nome: ${semCnes.join(', ')}. Cadastre o CNES em Cadastros › Unidades para casar com segurança.` });
  if (fora) res.push({ nivel: 'atencao', texto: `${fora} de ${a.linhas.length} linha(s) ficarão de fora (erro ou sem correspondência). Veja a aba "Fora da importação".` });
  return res;
}

export function ImportacaoView({ competencia, onRefreshQuadro }: Props) {
  const [arquivo, setArquivo] = useState('');
  const [analise, setAnalise] = useState<Analise | null>(null);
  const [decisoes, setDecisoes] = useState<Record<string, Decisao>>({});
  const [incluirPop, setIncluirPop] = useState(false);
  const [aba, setAba] = useState('revisar');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [unidade, setUnidade] = useState('');
  const [busca, setBusca] = useState('');
  const [modoLote, setModoLote] = useState<Modo>('completar');
  const [pagina, setPagina] = useState(0);
  // A lista filtrada fica fixa enquanto se revisa: aprovar um item não o faz sumir da tela.
  const [fixas, setFixas] = useState<Set<string> | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro'; msg: string } | null>(null);
  const leitor = useRef<(semanas: number) => LinhaImportacao[]>(() => []);
  const impressao = useRef('');
  const [historico, setHistorico] = useState<RegistroImportacao[]>([]);
  const carregarHistorico = () => api.getImportacoes(competencia.id)
    .then((r) => setHistorico(r.filter((x) => x.competencia_id === competencia.id))).catch(() => setHistorico([]));
  const consulta = useRef(0);

  const encerrada = competencia.estado === 'encerrada';

  const limpar = () => {
    consulta.current++;
    setAnalise(null); setArquivo(''); setDecisoes({}); setIncluirPop(false); setAba('revisar');
    setFiltro('todas'); setFixas(null); setUnidade(''); setBusca(''); setPagina(0); setConfirmando(false);
  };
  // A análise vale só para a competência em que foi feita.
  useEffect(() => { limpar(); setLendo(false); setMsg(null); void carregarHistorico(); }, [competencia.id]);

  const escolherArquivo = async (f: File | undefined) => {
    if (!f || encerrada || lendo || gravando) return;
    limpar(); setMsg(null); setLendo(true);
    const vez = consulta.current;
    try {
      const buf = await f.arrayBuffer();
      // CSV: decodifica como UTF-8 (sem BOM) e lê tudo como texto, preservando acentos e zeros do CNES.
      const wb = /\.csv$/i.test(f.name)
        ? XLSX.read(new TextDecoder('utf-8').decode(buf).replace(/^﻿/, ''), { type: 'string', raw: true })
        : XLSX.read(buf, { type: 'array' });
      const nomeAba = wb.SheetNames.find((n) => /lan[cç]amento/i.test(n)) || wb.SheetNames[0];
      const brutas = XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[nomeAba], { defval: '' });
      if (!brutas.length) throw new Error('O arquivo está vazio ou não tem linhas de dados.');
      leitor.current = (semanas) => {
        if ('total_mes' in brutas[0] && semanas !== 4) throw new Error('O CSV do PEC vem em 4 semanas, mas esta competência tem outra divisão.');
        return brutas.map((r, i) => lerLinha(r, i, semanas));
      };
      impressao.current = impressaoDoArquivo(brutas);
      const nova = await analisar(competencia.id, leitor.current, impressao.current);
      if (vez !== consulta.current) return;
      setArquivo(f.name); setAnalise(nova);
      setDecisoes(Object.fromEntries(nova.metas.map((m) => [m.meta_id, { modo: modoSugerido(m), aprovada: false }])));
    } catch (err: any) {
      if (vez === consulta.current) setMsg({ tom: 'erro', msg: err.message || 'Não foi possível ler o arquivo. Use o modelo de lançamento em .xlsx.' });
    } finally { setLendo(false); }
  };

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');
    return (analise?.metas ?? []).filter((m) => (!unidade || m.unidade === unidade)
      && (!termo || `${m.profissional} ${m.atividade}`.toLocaleLowerCase('pt-BR').includes(termo))
      && (!fixas || fixas.has(m.meta_id)));
  }, [analise, busca, unidade, fixas]);

  const unidades = useMemo(() => [...new Set((analise?.metas ?? []).map((m) => m.unidade))], [analise]);
  const pagRevisao = paginar(filtradas, pagina, POR_PAGINA);
  const topo = useRef<HTMLDivElement>(null);
  // Ao trocar de página, volta para o começo da lista.
  const irPara = (n: number) => { setPagina(n); topo.current?.scrollIntoView({ block: 'start' }); };
  const aprovadas = (analise?.metas ?? []).filter((m) => decisoes[m.meta_id]?.aprovada);
  const comMudanca = aprovadas.filter((m) => updatesDaMeta(m, decisoes[m.meta_id].modo).length);
  const aGravar = comMudanca.flatMap((m) => updatesDaMeta(m, decisoes[m.meta_id].modo));
  const pops = incluirPop ? analise?.populacoes ?? [] : [];
  const porModo = (modo: Modo) => comMudanca.filter((m) => decisoes[m.meta_id].modo === modo).length;
  const criticasAprovadas = comMudanca.filter((m) => temNivel(m, 'critico')).length;

  const aplicarEmLote = (mudar: (m: MetaRevisao, d: Decisao) => Decisao) =>
    setDecisoes((prev) => ({ ...prev, ...Object.fromEntries(filtradas.map((m) => [m.meta_id, mudar(m, prev[m.meta_id])])) }));
  const filtrar = (f: Filtro) => {
    setFiltro(f); setPagina(0); setAba('revisar');
    setFixas(f === 'todas' ? null : new Set((analise?.metas ?? []).filter((m) => passa(m, f, !!decisoes[m.meta_id]?.aprovada)).map((m) => m.meta_id)));
  };

  const baixarComparativo = () => {
    if (!analise) return;
    const linhas = analise.metas.flatMap((m) => {
      const d = decisoes[m.meta_id];
      const mudancas = new Map(updatesDaMeta(m, d.modo).map((u) => [u.semana, u.quantidade]));
      return m.semanas.filter((s) => s.arquivo !== undefined || s.atual !== undefined).map((s) => ({
        Unidade: m.unidade, Profissional: m.profissional, Atividade: m.atividade, Semana: s.semana,
        'Lançado': s.atual ?? '', Arquivo: s.arquivo ?? '', 'Diferença': s.arquivo === undefined ? '' : s.arquivo - (s.atual ?? 0),
        'Resultado previsto': mudancas.get(s.semana) ?? s.atual ?? '', 'Ação': ROTULO_MODO[d.modo], Aprovada: d.aprovada ? 'Sim' : 'Não',
        Apontamentos: m.apontamentos.map((a) => a.texto).join(' | '), 'Linhas do arquivo': m.linhas.join(', '),
      }));
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), 'Comparativo');
    XLSX.writeFile(wb, `comparativo-importacao-${competencia.id}.xlsx`);
  };

  const gravar = async () => {
    if (!analise || gravando) return;
    setGravando(true); setMsg(null);
    try {
      // Se alguém lançou produção depois da leitura, a revisão precisa ser refeita (somar usaria um valor antigo).
      const nova = await analisar(competencia.id, leitor.current, impressao.current);
      const retrato = (m?: MetaRevisao) => JSON.stringify(m?.semanas ?? null);
      const novas = new Map(nova.metas.map((m) => [m.meta_id, m]));
      const mudadas = new Set(aprovadas.filter((m) => retrato(m) !== retrato(novas.get(m.meta_id))).map((m) => m.meta_id));
      const popMudou = pops.some((p) => nova.populacoes.find((n) => n.vinculo_id === p.vinculo_id)?.atual !== p.atual);
      if (mudadas.size || popMudou) {
        setAnalise(nova); setFiltro('todas'); setFixas(null);
        setDecisoes((prev) => Object.fromEntries(nova.metas.map((m) => [m.meta_id, !prev[m.meta_id] || mudadas.has(m.meta_id) ? { modo: modoSugerido(m), aprovada: false } : prev[m.meta_id]])));
        if (popMudou) setIncluirPop(false);
        setMsg({ tom: 'erro', msg: 'Os lançamentos mudaram desde a leitura do arquivo. Nada foi gravado: revise as metas que voltaram a ficar pendentes.' });
        return;
      }
      await api.gravarImportacao(competencia.id, aGravar, {
        impressao: impressao.current, arquivo_nome: arquivo, populacoes: pops.length,
        metas: comMudanca.map((m) => ({ meta_id: m.meta_id, modo: decisoes[m.meta_id].modo })),
      });
      for (const p of pops) await api.saveAcsPopulacao(p.vinculo_id, competencia.id, p.arquivo);
      limpar();
      setMsg({ tom: 'ok', msg: `Importação concluída em ${competencia.nome}: ${aGravar.length} valor(es) semanais e ${pops.length} população(ões) gravados.` });
      onRefreshQuadro();
      void carregarHistorico();
    } catch (err: any) { setMsg({ tom: 'erro', msg: err.message || 'Erro ao gravar a importação.' }); }
    finally { setGravando(false); setConfirmando(false); }
  };

  const comErro = analise?.linhas.filter((l) => l.erros.length) ?? [];
  const fora = [
    ...comErro.map((l) => ({ l, motivo: l.erros.join(' ') })),
    ...(analise?.resultado.semCorrespondencia ?? []).map((l) => ({ l, motivo: analise!.resultado.motivos[l.linha] || 'sem correspondência' })),
  ];
  const naoCasadas = new Set(fora.map((f) => f.l.linha));
  const infoDemanda = (analise?.linhas ?? []).filter((l) => !naoCasadas.has(l.linha) && /demanda espont/i.test(l.atividade) && (l.deCidZ760Z01 !== undefined || l.deCiapA98 !== undefined));
  const pagFora = paginar(fora, pagina, LINHAS_POR_PAGINA);
  const pagPop = paginar(analise?.populacoes ?? [], pagina, LINHAS_POR_PAGINA);
  const pagInfo = paginar(infoDemanda, pagina, LINHAS_POR_PAGINA);
  const cartoes: [Filtro, string, string][] = [['nova', 'Dados novos', ''], ['divergente', 'Divergentes', 'is-atencao'], ['igual', 'Já iguais', ''], ['critico', 'Críticas', 'is-critico'], ['aprovada', 'Aprovadas', 'is-ok']];

  return (
    <div className="flex flex-col gap-4">
      <Card title={`Importar produção · ${competencia.nome}`} subtitle="Envie o CSV extraído do PEC ou a planilha de lançamento, revise cada meta e aprove o que deve ir para a produção. Nada é gravado antes da confirmação.">
        {encerrada ? <p className="text-body text-warning mb-3">Esta competência está encerrada: a importação está bloqueada.</p> : null}
        <label className={`ma-drop ${encerrada ? 'is-disabled' : ''}`}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void escolherArquivo(e.dataTransfer.files[0]); }}>
          <Upload className="w-5 h-5" aria-hidden="true" />
          <span><strong>{lendo ? 'Lendo arquivo…' : arquivo || 'Escolher ou arrastar o arquivo'}</strong><small>.csv, .xlsx ou .xls{arquivo ? ' · escolher outro recomeça a revisão' : ''}</small></span>
          <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" disabled={encerrada || lendo || gravando} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void escolherArquivo(f); }} />
        </label>
        {msg ? <p role={msg.tom === 'erro' ? 'alert' : 'status'} className={`mt-3 text-body flex items-center gap-2 ${msg.tom === 'erro' ? 'text-danger' : 'text-success'}`}>{msg.tom === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : null}{msg.msg}</p> : null}
        {historico.length ? (
          <details className="mt-3">
            <summary className="cursor-pointer text-body-strong">Importações já feitas nesta competência ({historico.length})</summary>
            <ul className="ma-imp-historico">
              {historico.map((h) => <li key={h.id}><strong>{h.arquivo_nome}</strong><span>{fmtDataHora(h.criada_em)} · {h.usuario_nome} · {h.valores} valor(es){h.populacoes ? ` · ${h.populacoes} população(ões)` : ''}</span></li>)}
            </ul>
          </details>
        ) : null}
      </Card>

      {analise ? (
        <>
          <div className="ma-imp-resumo">
            {cartoes.map(([id, rotulo, tom]) => (
              <button key={id} type="button" className={`ma-imp-resumo__item focus-ring ${tom} ${filtro === id ? 'is-active' : ''}`} aria-pressed={filtro === id} onClick={() => filtrar(filtro === id ? 'todas' : id)}>
                <strong>{analise.metas.filter((m) => passa(m, id, !!decisoes[m.meta_id]?.aprovada)).length}</strong>
                <span>{rotulo}</span>
              </button>
            ))}
          </div>

          <ul className="ma-imp-avisos" aria-label="Apontamentos do arquivo">
            {apontamentosGerais(analise, competencia.nome).map((a) => <li key={a.texto} className={`is-${a.nivel}`}>{a.texto}</li>)}
          </ul>

          <div ref={topo} />
          <Tabs variant="segmented" value={aba} onChange={(id) => { setAba(id); setPagina(0); }} items={[
            { id: 'revisar', label: 'Revisar metas', count: analise.metas.length },
            { id: 'fora', label: 'Fora da importação', count: fora.length },
            ...(analise.populacoes.length ? [{ id: 'populacao', label: 'População ACS', count: analise.populacoes.length }] : []),
            ...(infoDemanda.length ? [{ id: 'info', label: 'Informativos', count: infoDemanda.length }] : []),
          ]} />

          {aba === 'revisar' ? (
            <>
              <div className="ma-card flex flex-col gap-3">
                <div className="ma-filter-panel__fields">
                  <Input label="Profissional ou atividade" icon={Search} type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(0); }} />
                  <Select label="Unidade" value={unidade} onChange={(e) => { setUnidade(e.target.value); setPagina(0); }}>
                    <option value="">Todas as unidades</option>
                    {unidades.map((u) => <option key={u} value={u}>{u}</option>)}
                  </Select>
                  <Select label="Mostrar" value={filtro} onChange={(e) => filtrar(e.target.value as Filtro)}>
                    {Object.entries(ROTULO_FILTRO).map(([id, r]) => <option key={id} value={id}>{r}</option>)}
                  </Select>
                  <Select label={`Ação para as ${filtradas.length} filtradas`} value={modoLote} onChange={(e) => setModoLote(e.target.value as Modo)}>
                    {Object.entries(ROTULO_MODO).map(([id, r]) => <option key={id} value={id}>{r}</option>)}
                  </Select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" disabled={!filtradas.length} onClick={() => aplicarEmLote(() => ({ modo: modoLote, aprovada: false }))}>Aplicar ação</Button>
                  <Button size="sm" variant="secondary" disabled={!filtradas.some((m) => !temNivel(m, 'critico'))} onClick={() => aplicarEmLote((m, d) => (temNivel(m, 'critico') ? d : { ...d, aprovada: true }))}>Aprovar filtradas sem crítica</Button>
                  <Button size="sm" variant="ghost" disabled={!filtradas.length} onClick={() => aplicarEmLote((_, d) => ({ ...d, aprovada: false }))}>Desmarcar filtradas</Button>
                  <Button size="sm" variant="ghost" icon={Download} onClick={baixarComparativo}>Baixar comparativo (.xlsx)</Button>
                </div>
              </div>

              {pagRevisao.itens.map((m) => (
                <RevisaoMeta key={m.meta_id} meta={m} periodos={analise.periodos} {...decisoes[m.meta_id]}
                  onModo={(modo) => setDecisoes((p) => ({ ...p, [m.meta_id]: { modo, aprovada: false } }))}
                  onAprovar={(aprovada) => setDecisoes((p) => ({ ...p, [m.meta_id]: { ...p[m.meta_id], aprovada } }))} />
              ))}
              {!filtradas.length ? <p className="ma-card text-body text-ink-muted">Nenhuma meta neste filtro.</p> : null}
              <Paginacao atual={pagRevisao.atual} total={pagRevisao.total} onChange={irPara} />
            </>
          ) : null}

          {aba === 'fora' ? (
            fora.length ? (
              <div className="flex flex-col gap-2">
                <p className="text-caption text-ink-muted">Estas linhas não serão gravadas.</p>
                <Table>
                  <thead><tr><Th>Linha</Th><Th>Motivo</Th><Th>Unidade (CNES)</Th><Th>Profissional (CBO)</Th><Th>Atividade</Th></tr></thead>
                  <tbody>
                    {pagFora.itens.map(({ l, motivo }) => (
                      <tr key={l.linha}><Td>{l.linha}</Td><Td>{motivo}</Td><Td>{l.unidade}{l.cnes ? ` (${l.cnes})` : ''}</Td><Td>{l.profissional || l.codigo}{l.cbo ? ` (${l.cbo})` : ''}</Td><Td>{l.atividade}</Td></tr>
                    ))}
                  </tbody>
                </Table>
                <Paginacao atual={pagFora.atual} total={pagFora.total} onChange={irPara} />
              </div>
            ) : <p className="ma-card text-body text-ink-muted">Todas as linhas foram reconhecidas.</p>
          ) : null}

          {aba === 'populacao' ? (
            <div className="flex flex-col gap-2">
              <label className="ma-imp-check"><input type="checkbox" checked={incluirPop} onChange={(e) => setIncluirPop(e.target.checked)} /> Aprovar a atualização de {analise.populacoes.length} população(ões)</label>
              <Table>
                <thead><tr><Th>Profissional</Th><Th>Unidade</Th><Th numeric>Atual</Th><Th numeric>Arquivo</Th></tr></thead>
                <tbody>{pagPop.itens.map((p) => <tr key={p.vinculo_id}><Td>{p.profissional}</Td><Td>{p.unidade}</Td><Td numeric>{p.atual ?? '—'}</Td><Td numeric>{p.arquivo}</Td></tr>)}</tbody>
              </Table>
              <Paginacao atual={pagPop.atual} total={pagPop.total} onChange={irPara} />
            </div>
          ) : null}

          {aba === 'info' ? (
            <div className="flex flex-col gap-2">
              <p className="text-caption text-ink-muted">Demanda espontânea: apenas informativo, não é gravado. de_cid_z760_z01: {infoDemanda.reduce((t, l) => t + (l.deCidZ760Z01 ?? 0), 0)} · de_ciap_a98: {infoDemanda.reduce((t, l) => t + (l.deCiapA98 ?? 0), 0)}</p>
              <Table>
                <thead><tr><Th>Profissional</Th><Th>Unidade</Th><Th numeric>de_cid_z760_z01</Th><Th numeric>de_ciap_a98</Th></tr></thead>
                <tbody>{pagInfo.itens.map((l) => <tr key={l.linha}><Td>{l.profissional}</Td><Td>{l.unidade}</Td><Td numeric>{l.deCidZ760Z01 ?? 0}</Td><Td numeric>{l.deCiapA98 ?? 0}</Td></tr>)}</tbody>
              </Table>
              <Paginacao atual={pagInfo.atual} total={pagInfo.total} onChange={irPara} />
            </div>
          ) : null}

          <div className="ma-imp-rodape">
            <p><strong>{aprovadas.length} de {analise.metas.length}</strong> metas aprovadas · {aGravar.length} valor(es) semanais mudam{pops.length ? ` · ${pops.length} população(ões)` : ''}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={limpar} disabled={gravando}>Cancelar</Button>
              <Button icon={CheckCircle2} disabled={encerrada || gravando || !(aGravar.length + pops.length)} onClick={() => setConfirmando(true)}>Revisar e gravar</Button>
            </div>
          </div>

          {confirmando ? (
            <ConfirmDialog title={`Gravar em ${competencia.nome}?`} busy={gravando} confirmLabel={gravando ? 'Gravando…' : 'Gravar na produção'} onCancel={() => setConfirmando(false)} onConfirm={gravar}
              message={[
                `${aGravar.length} valor(es) semanais serão alterados: ${porModo('completar')} meta(s) preenchendo vazias, ${porModo('somar')} somando e ${porModo('substituir')} substituindo.`,
                pops.length ? `${pops.length} população(ões) serão atualizadas.` : '',
                analise.anteriores.length ? 'ESTE ARQUIVO JÁ FOI IMPORTADO ANTES.' : '',
                criticasAprovadas ? `Atenção: ${criticasAprovadas} meta(s) com apontamento crítico estão incluídas.` : '',
                porModo('somar') ? 'Importar o mesmo arquivo de novo somando duplica a produção.' : '',
              ].filter(Boolean).join(' ')} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
