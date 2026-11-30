import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { Cargo, Competencia, Contract, ContractLot, Equipe, Unit, Vinculo } from '../types';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { UnidadesTab } from './cadastros/UnidadesTab';
import { CargosTab } from './cadastros/CargosTab';
import { EquipesTab } from './cadastros/EquipesTab';
import { ExclusaoCascataDialog } from './cadastros/ExclusaoCascataDialog';
import { MetasDoCargoModal } from './MetasDoCargoModal';
import type { AlvoExclusao, TabProps } from './cadastros/shared';

interface BaseEquipes extends Base { competencias: Competencia[]; competenciaId: string; unidadeInicial?: string }

interface Base { contrato: Contract; lote: ContractLot; contracts: Contract[]; onClose: () => void; onChanged: () => void }

function useRede(onChanged: () => void, competenciaId?: string) {
  const [unidades, setUnidades] = useState<Unit[]>([]);
  const [equipes, setEquipes] = useState<Equipe[]>([]);
  const [vinculos, setVinculos] = useState<Vinculo[]>([]);
  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<AlvoExclusao | null>(null);
  const carregar = useCallback(async () => {
    const [u, c, e, v] = await Promise.all([
      api.getUnidades(), api.getCargos(), api.getEquipes(), competenciaId ? api.getVinculos({ competencia_id: competenciaId }) : Promise.resolve([] as Vinculo[]),
    ]);
    setUnidades(u); setCargos(c); setEquipes(e); setVinculos(v);
  }, [competenciaId]);
  useEffect(() => { carregar().catch(console.error); }, [carregar]);
  const reload = useCallback(() => { carregar().catch(console.error); onChanged(); }, [carregar, onChanged]);
  const feedback = useCallback((m: string) => { setAviso(m); setTimeout(() => setAviso(null), 4000); }, []);
  return { unidades, equipes, vinculos, cargos, aviso, alvo, setAlvo, reload, feedback };
}

const propsBase = (r: ReturnType<typeof useRede>, extra: Partial<TabProps>, contracts: Contract[], lote: ContractLot): TabProps => ({
  dados: { unidades: r.unidades.filter((u) => u.lote_id === lote.id), equipes: r.equipes.filter((e) => e.lote_id === lote.id), cargos: r.cargos, profissionais: [], vinculos: r.vinculos },
  contracts, competencias: [], currentUser: null, reload: r.reload, feedback: r.feedback, excluir: r.setAlvo, loteFixoId: lote.id, ...extra,
});

/** Unidades do lote, dentro do acompanhamento (o lote é fixo). */
export function UnidadesModal({ contrato, lote, contracts, onClose, onChanged, onEquipes }: Base & { onEquipes?: (unit: Unit) => void }) {
  const r = useRede(onChanged);
  return (
    <Modal title="Unidades do lote" subtitle={`${contrato.titulo} · Lote ${lote.numero} (${lote.area})`} size="xl" onClose={onClose}>
      {r.aviso ? <div role="status" className="mb-3"><Badge tone="success">{r.aviso}</Badge></div> : null}
      <UnidadesTab {...propsBase(r, { onEquipesDaUnidade: onEquipes }, contracts, lote)} />
      {r.alvo ? <ExclusaoCascataDialog alvo={r.alvo} onClose={() => r.setAlvo(null)} onDone={(m) => { r.setAlvo(null); r.feedback(m); r.reload(); }} /> : null}
    </Modal>
  );
}

/** Cargos (CBO) e suas metas, dentro do acompanhamento. */
export function CargosModal({ contrato, lote, contracts, onClose, onChanged }: Base) {
  const r = useRede(onChanged);
  const [metas, setMetas] = useState<Cargo | null>(null);
  return (
    <Modal title="Cargos e metas" subtitle={`${contrato.titulo} · Lote ${lote.numero} (${lote.area})`} size="xl" onClose={onClose}>
      {r.aviso ? <div role="status" className="mb-3"><Badge tone="success">{r.aviso}</Badge></div> : null}
      <CargosTab {...propsBase(r, { onMetasCargo: setMetas }, contracts, lote)} />
      {r.alvo ? <ExclusaoCascataDialog alvo={r.alvo} onClose={() => r.setAlvo(null)} onDone={(m) => { r.setAlvo(null); r.feedback(m); r.reload(); }} /> : null}
      {metas ? <MetasDoCargoModal cargo={metas} contrato={contrato} lote={lote} onClose={() => setMetas(null)} onSaved={(m) => { r.feedback(m); onChanged(); }} /> : null}
    </Modal>
  );
}

/** Equipes das unidades do lote e a composição de cada uma (por competência), dentro do acompanhamento. */
export function EquipesModal({ contrato, lote, contracts, competencias, competenciaId, unidadeInicial, onClose, onChanged }: BaseEquipes) {
  const r = useRede(onChanged, competenciaId);
  const nomeUnidade = r.unidades.find((u) => u.id === unidadeInicial)?.nome;
  return (
    <Modal title="Equipes" subtitle={`${contrato.titulo} · Lote ${lote.numero} (${lote.area})`} size="xl" onClose={onClose}>
      {r.aviso ? <div role="status" className="mb-3"><Badge tone="success">{r.aviso}</Badge></div> : null}
      <EquipesTab {...propsBase(r, { competencias, activeCompetenciaId: competenciaId, filtroInicial: nomeUnidade }, contracts, lote)} />
      {r.alvo ? <ExclusaoCascataDialog alvo={r.alvo} onClose={() => r.setAlvo(null)} onDone={(m) => { r.setAlvo(null); r.feedback(m); r.reload(); }} /> : null}
    </Modal>
  );
}
