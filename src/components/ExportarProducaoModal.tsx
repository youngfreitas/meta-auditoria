import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Download, X } from 'lucide-react';
import { api, baixarArquivo } from '../services/api';
import type { Competencia, Equipe, Unit, Vinculo } from '../types';
import { Button, Input, Modal } from '../ui';

interface Props {
  competencias: Competencia[];
  competenciaAtualId: string;
  loteId: string;
  onClose: () => void;
}

interface Opcao {
  id: string;
  nome: string;
  detalhe?: string;
}

interface DadosCompetencia {
  semanas: Awaited<ReturnType<typeof api.getSemanas>>;
  vinculos: Vinculo[];
}

const normalizar = (text: string) => text.trim().normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR');
const alterarSelecao = <T,>(ids: T[], id: T) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
const correspondeAoFiltro = (ids: string[], id?: string | null) => ids.length === 0 || (id != null && ids.includes(id));
const ordenarPorNome = (a: Opcao, b: Opcao) => a.nome.localeCompare(b.nome, 'pt-BR');
const diaMes = (data: string) => data.slice(5).split('-').reverse().join('/');

function MenuSelecao({ titulo, resumo, children }: { titulo: string; resumo: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const fechar = () => { if (menu.current) menu.current.open = false; };

  useEffect(() => {
    const aoClicarFora = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) fechar();
    };
    document.addEventListener('pointerdown', aoClicarFora);
    return () => document.removeEventListener('pointerdown', aoClicarFora);
  }, []);

  function fecharEVoltar() {
    fechar();
    menu.current?.querySelector('summary')?.focus();
  }

  return (
    <details className="ma-export-menu" ref={menu}
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) fechar(); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menu.current?.open) {
          event.preventDefault();
          event.stopPropagation();
          fecharEVoltar();
        }
      }}>
      <summary className="focus-ring">
        <span><strong>{titulo}</strong><small>{resumo}</small></span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="ma-export-menu__options">{children}</div>
    </details>
  );
}

function SelecaoPorBusca({ titulo, placeholder, opcoes, selecionados, onChange, disabled, vazio }: {
  titulo: string;
  placeholder: string;
  opcoes: Opcao[];
  selecionados: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
  vazio: string;
}) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [busca, setBusca] = useState('');
  const [emFoco, setEmFoco] = useState(false);
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  const resultados = termos.length && !disabled ? opcoes.filter((opcao) =>
    termos.every((termo) => normalizar(opcao.nome).includes(termo))) : [];
  const limite = 8;

  function selecionar(opcao: Opcao) {
    onChange(alterarSelecao(selecionados, opcao.id));
    setBusca('');
    campo.current?.focus();
  }

  return (
    <div className="ma-export-search" onFocus={() => setEmFoco(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setEmFoco(false); }}>
      <Input label={titulo} inputRef={campo} type="search" icon="search" placeholder={placeholder} value={busca}
        disabled={disabled} onChange={(event) => setBusca(event.target.value)}
        aria-describedby={`${id}-estado`}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && resultados.length === 1) {
            event.preventDefault();
            selecionar(resultados[0]);
          }
          if (event.key === 'Escape' && busca) {
            event.preventDefault();
            event.stopPropagation();
            setBusca('');
          }
        }} />
      <div id={`${id}-estado`} role="status" className="text-caption text-ink-muted">
        {!termos.length ? (selecionados.length ? `${selecionados.length} na seleção` : vazio)
          : resultados.length === 0 ? 'Nenhum resultado para esta busca.'
          : resultados.length > limite ? `${resultados.length} resultados. Digite mais do nome para refinar.`
          : `${resultados.length} ${resultados.length === 1 ? 'resultado' : 'resultados'}.`}
      </div>
      {emFoco && resultados.length > 0 ? (
        <ul className="ma-export-search__results" aria-label={`Resultados de ${titulo.toLowerCase()}`}>
          {resultados.slice(0, limite).map((opcao) => (
            <li key={opcao.id}>
              <button type="button" className="focus-ring" aria-pressed={selecionados.includes(opcao.id)} onClick={() => selecionar(opcao)}>
                <strong>{opcao.nome}</strong>
                {opcao.detalhe ? <span>{opcao.detalhe}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {selecionados.length > 0 ? (
        <ul className="ma-export-search__selected" aria-label={`Seleção em ${titulo.toLowerCase()}`}>
          {opcoes.filter((opcao) => selecionados.includes(opcao.id)).map((opcao) => (
            <li key={opcao.id}>
              <button type="button" className="focus-ring" aria-label={`Remover ${opcao.nome} da seleção`} onClick={() => selecionar(opcao)}>
                {opcao.nome} <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function ExportarProducaoModal({ competencias, competenciaAtualId, loteId, onClose }: Props) {
  const [comps, setComps] = useState([competenciaAtualId]);
  const [semanas, setSemanas] = useState<number[] | null>(null);
  const [unids, setUnids] = useState<string[]>([]);
  const [equipes, setEquipes] = useState<string[]>([]);
  const [profs, setProfs] = useState<string[]>([]);
  const [formato, setFormato] = useState<'pdf' | 'csv'>('pdf');
  const [erro, setErro] = useState('');
  const [erroFiltros, setErroFiltros] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [rede, setRede] = useState<{ unidades: Unit[]; equipes: Equipe[] } | null>(null);
  const [dados, setDados] = useState<Record<string, DadosCompetencia>>({});
  const cache = useRef(new Map<string, Promise<DadosCompetencia>>());

  useEffect(() => {
    let ativa = true;
    if (rede) return;
    Promise.all([api.getUnidades(), api.getEquipes()])
      .then(([unidades, equipesDoLote]) => {
        if (ativa) setRede({
          unidades: unidades.filter((u) => u.lote_id === loteId),
          equipes: equipesDoLote.filter((e) => unidades.some((u) => u.id === e.unit_id && u.lote_id === loteId)),
        });
      })
      .catch(() => { if (ativa) setErroFiltros('Não foi possível carregar unidades e equipes.'); });
    return () => { ativa = false; };
  }, [loteId, rede, tentativa]);

  useEffect(() => {
    let ativa = true;
    Promise.all(comps.map(async (id) => {
      let consulta = cache.current.get(id);
      if (!consulta) {
        consulta = Promise.all([api.getSemanas(id), api.getVinculos({ competencia_id: id })])
          .then(([periodos, vinculos]) => ({ semanas: periodos, vinculos }))
          .catch((err) => { cache.current.delete(id); throw err; });
        cache.current.set(id, consulta);
      }
      return [id, await consulta] as const;
    }))
      .then((entries) => { if (ativa) setDados(Object.fromEntries(entries)); })
      .catch(() => { if (ativa) setErroFiltros('Não foi possível carregar semanas e profissionais da competência.'); });
    return () => { ativa = false; };
  }, [comps, tentativa]);

  const compsAtivas = competencias.filter((c) => comps.includes(c.id));
  const carregando = !rede || comps.some((id) => !dados[id]);
  const periodos = comps.flatMap((id) => dados[id]?.semanas ?? []);
  const disponiveis = [...new Set(periodos.map((s) => s.numero))].sort((a, b) => a - b);
  const semanasAtivas = disponiveis.filter((n) => semanas === null || semanas.includes(n));
  const unidades = rede?.unidades ?? [];
  const equipesDisponiveis = (rede?.equipes ?? []).filter((e) => correspondeAoFiltro(unids, e.unit_id));
  const equipesAtivas = equipes.filter((id) => equipesDisponiveis.some((e) => e.id === id));
  const idsDoLote = new Set(unidades.map((u) => u.id));
  const vinculos = comps.flatMap((id) => dados[id]?.vinculos ?? []).filter((v) =>
    idsDoLote.has(v.unit_id) && correspondeAoFiltro(unids, v.unit_id) && correspondeAoFiltro(equipesAtivas, v.team_id));
  const pessoas = new Map<string, { nome: string; locais: Set<string> }>();
  for (const v of vinculos) {
    const pessoa = pessoas.get(v.professional_id) ?? { nome: v.professional_nome, locais: new Set<string>() };
    pessoa.locais.add(v.team_nome ? `${v.unit_nome} · ${v.team_nome}` : v.unit_nome);
    pessoas.set(v.professional_id, pessoa);
  }
  const profissionais = [...pessoas].map(([id, pessoa]) => ({
    id, nome: pessoa.nome, detalhe: [...pessoa.locais].join(' / '),
  })).sort(ordenarPorNome);
  const profsAtivos = profs.filter((id) => pessoas.has(id));

  useEffect(() => {
    if (carregando || erroFiltros) return;
    if (equipesAtivas.length !== equipes.length) setEquipes(equipesAtivas);
    if (profsAtivos.length !== profs.length) setProfs(profsAtivos);
  }, [carregando, erroFiltros, equipesAtivas, equipes.length, profsAtivos, profs.length]);

  const podeExportar = !ocupado && !carregando && !erroFiltros && comps.length > 0 && semanasAtivas.length > 0
    && profissionais.length > 0 && profsAtivos.length === profs.length && equipesAtivas.length === equipes.length;

  async function exportar() {
    if (!podeExportar) return;
    setErro('');
    setOcupado(true);
    try {
      await baixarArquivo('/api/export/producao', `Producao.${formato}`, {
        competencia_ids: comps, semanas: semanasAtivas, lote_id: loteId,
        unidade_ids: unids.length ? unids : unidades.map((u) => u.id),
        equipe_ids: equipesAtivas, professional_ids: profsAtivos, formato,
      }, (res) => {
        if (equipesAtivas.length && res.headers.get('x-meta-filtro-equipes') !== 'aplicado') {
          throw new Error('Reinicie o servidor local para exportar com filtro de equipe.');
        }
      });
      onClose();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível exportar a produção.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Modal title="Exportar produção" subtitle="Defina o período e, se quiser, recorte o relatório por unidade, equipe ou profissional."
      size="lg" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={ocupado}>Cancelar</Button>
        <Button icon={Download} onClick={exportar} disabled={!podeExportar}>{ocupado ? 'Gerando…' : `Exportar ${formato.toUpperCase()}`}</Button></>}>
      {erro || erroFiltros ? <div role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2">
        {erroFiltros || erro}
        {erroFiltros ? <Button size="sm" variant="ghost" onClick={() => { setErroFiltros(''); setTentativa((n) => n + 1); }}>Tentar novamente</Button> : null}
      </div> : null}
      <div className="ma-export-grid">
        <MenuSelecao titulo="Competências" resumo={compsAtivas.map((c) => c.nome).join(', ') || 'Escolha uma competência'}>
          {competencias.map((c) => (
            <label key={c.id}><input type="checkbox" checked={comps.includes(c.id)} onChange={() => setComps((ids) => alterarSelecao(ids, c.id))} /> {c.nome}</label>
          ))}
        </MenuSelecao>
        <MenuSelecao titulo="Semanas" resumo={carregando ? 'Carregando semanas…' : !disponiveis.length ? 'Escolha uma competência'
          : semanas === null ? 'Todas as semanas' : semanasAtivas.map((n) => `Semana ${n}`).join(', ') || 'Escolha uma semana'}>
          {!carregando && disponiveis.length ? (
            <>
              <label><input type="checkbox" checked={semanasAtivas.length === disponiveis.length} onChange={() =>
                setSemanas(semanasAtivas.length === disponiveis.length ? [] : null)} /> Todas as semanas</label>
              {disponiveis.map((n) => {
                const periodo = comps.length === 1 ? periodos.find((s) => s.numero === n) : undefined;
                return (
                  <label key={n}>
                    <input type="checkbox" checked={semanasAtivas.includes(n)} onChange={() => setSemanas(alterarSelecao(semanasAtivas, n))} />
                    <span>Semana {n} {periodo ? <small>· {diaMes(periodo.data_inicio)} a {diaMes(periodo.data_fim)}</small> : null}</span>
                  </label>
                );
              })}
            </>
          ) : <p className="text-caption text-ink-muted px-2 py-1">{carregando ? 'Carregando…' : 'Escolha uma competência.'}</p>}
        </MenuSelecao>
        <SelecaoPorBusca titulo="Buscar unidade" placeholder="Digite o nome da unidade" vazio="Todas as unidades do lote"
          opcoes={unidades.map((u) => ({ id: u.id, nome: u.nome })).sort(ordenarPorNome)}
          selecionados={unids} onChange={setUnids} disabled={!rede} />
        <SelecaoPorBusca titulo="Buscar equipe" placeholder="Digite o nome da equipe" vazio="Todas as equipes das unidades selecionadas"
          opcoes={equipesDisponiveis.map((e) => ({ id: e.id, nome: e.nome, detalhe: e.unidade_nome })).sort(ordenarPorNome)}
          selecionados={equipesAtivas} onChange={setEquipes} disabled={!rede} />
        <div className="ma-export-grid__full">
          <SelecaoPorBusca titulo="Buscar profissional" placeholder="Digite o nome do profissional"
            vazio={carregando ? 'Carregando vínculos…' : !comps.length ? 'Escolha uma competência.'
              : profissionais.length ? 'Todos os profissionais dos filtros escolhidos' : 'Nenhum profissional vinculado nos filtros escolhidos.'}
            opcoes={profissionais} selecionados={profsAtivos} onChange={setProfs} disabled={carregando || !comps.length} />
        </div>
      </div>
      <fieldset className="flex flex-wrap gap-5 text-body">
        <legend className="text-body-strong text-ink mb-1">Formato</legend>
        <label className="flex items-center gap-2"><input type="radio" name="formato-exportacao" checked={formato === 'pdf'} onChange={() => setFormato('pdf')} /> PDF (relatório visual)</label>
        <label className="flex items-center gap-2"><input type="radio" name="formato-exportacao" checked={formato === 'csv'} onChange={() => setFormato('csv')} /> CSV (planilha)</label>
      </fieldset>
    </Modal>
  );
}
