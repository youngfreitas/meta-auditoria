import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { Cargo, Contract, ContractLot, Unit } from '../types';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { UnidadesTab } from './cadastros/UnidadesTab';
import { CargosTab } from './cadastros/CargosTab';
import { ExclusaoCascataDialog } from './cadastros/ExclusaoCascataDialog';
import { MetasDoCargoModal } from './MetasDoCargoModal';
import type { AlvoExclusao, TabProps } from './cadastros/shared';

interface Base { contrato: Contract; lote: ContractLot; contracts: Contract[]; onClose: () => void; onChanged: () => void }

function useRede(onChanged: () => void) {
  const [unidades, setUnidades] = useState<Unit[]>([]);
  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<AlvoExclusao | null>(null);
  const carregar = useCallback(async () => {
    const [u, c] = await Promise.all([api.getUnidades(), api.getCargos()]);
    setUnidades(u); setCargos(c);
  }, []);
  useEffect(() => { carregar().catch(console.error); }, [carregar]);
  const reload = useCallback(() => { carregar().catch(console.error); onChanged(); }, [carregar, onChanged]);
  const feedback = useCallback((m: string) => { setAviso(m); setTimeout(() => setAviso(null), 4000); }, []);
  return { unidades, cargos, aviso, alvo, setAlvo, reload, feedback };
}

const propsBase = (r: ReturnType<typeof useRede>, extra: Partial<TabProps>, contracts: Contract[], lote: ContractLot): TabProps => ({
  dados: { unidades: r.unidades.filter((u) => u.lote_id === lote.id), cargos: r.cargos, profissionais: [], vinculos: [] },
  contracts, competencias: [], currentUser: null, reload: r.reload, feedback: r.feedback, excluir: r.setAlvo, loteFixoId: lote.id, ...extra,
});

/** Unidades do lote, dentro do acompanhamento (o lote é fixo). */
export function UnidadesModal({ contrato, lote, contracts, onClose, onChanged }: Base) {
  const r = useRede(onChanged);
  return (
    <Modal title="Unidades do lote" subtitle={`${contrato.titulo} · Lote ${lote.numero} (${lote.area})`} size="xl" onClose={onClose}>
      {r.aviso ? <div role="status" className="mb-3"><Badge tone="success">{r.aviso}</Badge></div> : null}
      <UnidadesTab {...propsBase(r, {}, contracts, lote)} />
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
