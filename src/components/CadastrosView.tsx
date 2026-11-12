import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { Competencia, Contract, User } from '../types';
import { Card } from '../ui/Card';
import { Tabs } from '../ui/Tabs';
import { Badge } from '../ui/Badge';
import { UnidadesTab } from './cadastros/UnidadesTab';
import { EquipesTab } from './cadastros/EquipesTab';
import { CargosTab } from './cadastros/CargosTab';
import { ProfissionaisTab } from './cadastros/ProfissionaisTab';
import { VinculosTab } from './cadastros/VinculosTab';
import { ExclusaoCascataDialog } from './cadastros/ExclusaoCascataDialog';
import type { AlvoExclusao, CadastrosDados, TabProps } from './cadastros/shared';

export type CadastrosSubtab = 'unidades' | 'equipes' | 'cargos' | 'profissionais' | 'vinculos';
const SUBTABS: CadastrosSubtab[] = ['unidades', 'equipes', 'cargos', 'profissionais', 'vinculos'];

interface CadastrosViewProps {
  contracts: Contract[];
  currentUser: User | null;
  competencias: Competencia[];
  activeCompetenciaId?: string;
  onRefreshAll?: () => void;
  /** Aba inicial (vinda do menu ou dos links de inconsistências). */
  subtab?: string;
  filtro?: string;
}

const VAZIO: CadastrosDados = { unidades: [], equipes: [], cargos: [], profissionais: [], vinculos: [] };

export function CadastrosView({ contracts, currentUser, competencias, activeCompetenciaId, onRefreshAll, subtab, filtro }: CadastrosViewProps) {
  const [aba, setAba] = useState<CadastrosSubtab>(SUBTABS.includes(subtab as any) ? (subtab as CadastrosSubtab) : 'profissionais');
  const [dados, setDados] = useState<CadastrosDados>(VAZIO);
  const [carregando, setCarregando] = useState(true);
  const [aviso, setAviso] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<AlvoExclusao | null>(null);

  // O menu do topo pode trocar a aba enquanto esta tela já está aberta.
  useEffect(() => { if (SUBTABS.includes(subtab as any)) setAba(subtab as CadastrosSubtab); }, [subtab]);

  const carregar = useCallback(async () => {
    try {
      const [unidades, equipes, cargos, profissionais, vinculos] = await Promise.all([
        api.getUnidades(), api.getEquipes(), api.getCargos(), api.getProfissionais(), api.getVinculos(),
      ]);
      setDados({ unidades, equipes, cargos, profissionais, vinculos });
    } catch (e) { console.error(e); }
    finally { setCarregando(false); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const reload = useCallback(() => { carregar(); onRefreshAll?.(); }, [carregar, onRefreshAll]);
  const feedback = useCallback((msg: string) => { setAviso(msg); setTimeout(() => setAviso(null), 4000); }, []);

  const props: TabProps = {
    dados, contracts, competencias, activeCompetenciaId, currentUser, reload, feedback, excluir: setAlvo,
    filtroInicial: filtro,
  };

  return (
    <div className="flex flex-col gap-6">
      <Card title="Cadastros da rede" subtitle="Unidades, equipes, cargos, profissionais e vínculos mensais.">
        {aviso ? <div role="status" className="mb-4"><Badge tone="success">{aviso}</Badge></div> : null}
        <div className="ma-tabs-scroll"><Tabs value={aba} onChange={(id) => setAba(id as CadastrosSubtab)} items={[
          { id: 'unidades', label: 'Unidades', count: dados.unidades.length },
          { id: 'equipes', label: 'Equipes', count: dados.equipes.length },
          { id: 'cargos', label: 'Cargos & CBOs', count: dados.cargos.length },
          { id: 'profissionais', label: 'Profissionais', count: dados.profissionais.length },
          { id: 'vinculos', label: 'Vínculos', count: dados.vinculos.length },
        ]} /></div>
        <div className="mt-5">
          {carregando ? <p className="text-body text-ink-muted" role="status">Carregando cadastros…</p> : (
            <>
              {aba === 'unidades' && <UnidadesTab {...props} />}
              {aba === 'equipes' && <EquipesTab {...props} />}
              {aba === 'cargos' && <CargosTab {...props} />}
              {aba === 'profissionais' && <ProfissionaisTab {...props} />}
              {aba === 'vinculos' && <VinculosTab {...props} />}
            </>
          )}
        </div>
      </Card>
      {alvo ? (
        <ExclusaoCascataDialog alvo={alvo} onClose={() => setAlvo(null)} onDone={(msg) => { setAlvo(null); feedback(msg); reload(); }} />
      ) : null}
    </div>
  );
}
