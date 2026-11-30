import { useEffect, useMemo, useState } from 'react';
import { api, baixarArquivo } from '../services/api';
import type { Competencia, Unit } from '../types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

export interface ProfissionalOpcao { id: string; nome: string }

interface Props {
  competencias: Competencia[];
  competenciaAtualId: string;
  unidades: Unit[];
  profissionais: ProfissionalOpcao[];
  onClose: () => void;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function Selecao<T extends { id: string }>({ titulo, itens, rotulo, marcados, alternar, limpar }: {
  titulo: string; itens: T[]; rotulo: (i: T) => string; marcados: Set<string>; alternar: (id: string) => void; limpar: () => void;
}) {
  const [busca, setBusca] = useState('');
  const lista = itens.filter((i) => norm(rotulo(i)).includes(norm(busca)));
  return (
    <fieldset className="flex flex-col gap-2 min-w-0">
      <legend className="text-body-strong text-ink mb-1">{titulo} <span className="text-caption text-ink-muted font-normal">({marcados.size ? `${marcados.size} escolhido(s)` : 'todos'})</span></legend>
      <div className="flex gap-2">
        <Input aria-label={`Buscar ${titulo.toLowerCase()}`} icon="search" placeholder="Buscar…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1" />
        {marcados.size ? <Button type="button" variant="secondary" onClick={limpar}>Limpar</Button> : null}
      </div>
      <div className="max-h-48 overflow-auto border border-line rounded-md divide-y divide-line">
        {lista.map((i) => (
          <label key={i.id} className="flex items-center gap-2 px-3 py-1.5 text-body cursor-pointer hover:bg-surface-sunken">
            <input type="checkbox" checked={marcados.has(i.id)} onChange={() => alternar(i.id)} /> <span className="truncate">{rotulo(i)}</span>
          </label>
        ))}
        {lista.length === 0 ? <p className="px-3 py-2 text-caption text-ink-muted">Nada encontrado.</p> : null}
      </div>
    </fieldset>
  );
}

const alternarEm = (set: Set<string>, id: string) => { const n = new Set(set); n.has(id) ? n.delete(id) : n.add(id); return n; };

/** Exportação da produção por semana, filtrada por competência, semanas, unidades e profissionais (PDF ou CSV). */
export function ExportarProducaoModal({ competencias, competenciaAtualId, unidades, profissionais, onClose }: Props) {
  const [comps, setComps] = useState<Set<string>>(new Set([competenciaAtualId]));
  const [semanasPorComp, setSemanasPorComp] = useState<Record<string, number>>({});
  const [semanas, setSemanas] = useState<Set<number>>(new Set());
  const [unids, setUnids] = useState<Set<string>>(new Set());
  const [profs, setProfs] = useState<Set<string>>(new Set());
  const [formato, setFormato] = useState<'pdf' | 'csv'>('pdf');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    for (const id of comps) {
      if (semanasPorComp[id] !== undefined) continue;
      api.getSemanas(id).then((s) => setSemanasPorComp((m) => ({ ...m, [id]: s.length }))).catch((e) => setErro(e.message));
    }
  }, [comps, semanasPorComp]);

  const maxSemanas = useMemo(() => Math.max(0, ...[...comps].map((id) => semanasPorComp[id] ?? 0)), [comps, semanasPorComp]);
  // Por padrão, todas as semanas disponíveis; o usuário pode desmarcar.
  const [tocou, setTocou] = useState(false);
  useEffect(() => { if (!tocou) setSemanas(new Set(Array.from({ length: maxSemanas }, (_, i) => i + 1))); }, [maxSemanas, tocou]);

  const exportar = async () => {
    setErro(null); setOcupado(true);
    try {
      await baixarArquivo('/api/export/producao', `Producao.${formato}`, {
        competencia_ids: [...comps], semanas: [...semanas].filter((n) => n <= maxSemanas).sort((a, b) => a - b),
        unidade_ids: [...unids], professional_ids: [...profs], formato,
      });
      onClose();
    } catch (e: any) { setErro(e.message); } finally { setOcupado(false); }
  };

  return (
    <Modal title="Exportar produção" subtitle="Escolha o que entra no arquivo" size="xl" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose} disabled={ocupado}>Cancelar</Button>
        <Button onClick={exportar} disabled={ocupado || comps.size === 0 || semanas.size === 0}>{ocupado ? 'Gerando…' : `Exportar ${formato.toUpperCase()}`}</Button></>}>
      {erro ? <p role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2 mb-3">{erro}</p> : null}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="text-body-strong text-ink mb-1">Competência</legend>
          <div className="flex flex-wrap gap-3">
            {competencias.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-body"><input type="checkbox" checked={comps.has(c.id)} onChange={() => setComps((s) => alternarEm(s, c.id))} /> {c.nome}</label>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-body-strong text-ink mb-1">Semanas</legend>
          <div className="flex flex-wrap gap-3">
            {Array.from({ length: maxSemanas }, (_, i) => i + 1).map((n) => (
              <label key={n} className="flex items-center gap-2 text-body">
                <input type="checkbox" checked={semanas.has(n)} onChange={() => { setTocou(true); setSemanas((s) => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x; }); }} /> Semana {n}
              </label>
            ))}
            {maxSemanas === 0 ? <span className="text-caption text-ink-muted">Escolha uma competência.</span> : null}
          </div>
        </fieldset>
        <Selecao titulo="Unidades" itens={unidades} rotulo={(u) => u.nome} marcados={unids} alternar={(id) => setUnids((s) => alternarEm(s, id))} limpar={() => setUnids(new Set())} />
        <Selecao titulo="Profissionais" itens={profissionais} rotulo={(p) => p.nome} marcados={profs} alternar={(id) => setProfs((s) => alternarEm(s, id))} limpar={() => setProfs(new Set())} />
        <fieldset className="md:col-span-2 flex gap-5 text-body" role="radiogroup" aria-label="Formato">
          <legend className="text-body-strong text-ink mb-1">Formato</legend>
          <label className="flex items-center gap-2"><input type="radio" checked={formato === 'pdf'} onChange={() => setFormato('pdf')} /> PDF (relatório visual)</label>
          <label className="flex items-center gap-2"><input type="radio" checked={formato === 'csv'} onChange={() => setFormato('csv')} /> CSV (planilha)</label>
        </fieldset>
      </div>
    </Modal>
  );
}
