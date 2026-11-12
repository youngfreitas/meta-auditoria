import { useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { Vinculo } from '../../types';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select } from '../../ui/Input';
import { Badge } from '../../ui/Badge';
import { Table, Th, Td } from '../../ui/Table';
import { ConfirmDialog } from '../../ui/Modal';
import { api } from '../../services/api';
import { Toolbar, Vazio, norm, type TabProps } from './shared';
import { VincularProfissionalModal } from '../VincularProfissionalModal';

export function VinculosTab({ dados, competencias, activeCompetenciaId, currentUser, reload, feedback, filtroInicial }: TabProps) {
  const [competencia, setCompetencia] = useState(activeCompetenciaId ?? competencias[0]?.id ?? '');
  const [unidade, setUnidade] = useState('');
  const [cargo, setCargo] = useState('');
  const [busca, setBusca] = useState(filtroInicial ?? '');
  const [modal, setModal] = useState<{ vinculo?: Vinculo } | null>(null);
  const [apagar, setApagar] = useState<Vinculo | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const lista = useMemo(() => dados.vinculos.filter((v) =>
    (!competencia || v.competencia_id === competencia) && (!unidade || v.unit_id === unidade) && (!cargo || v.cargo_id === cargo)
    && norm(v.professional_nome).includes(norm(busca))), [dados.vinculos, competencia, unidade, cargo, busca]);

  const remover = async () => {
    if (!apagar) return;
    try { await api.deleteVinculo(apagar.id); feedback('Vínculo removido.'); setApagar(null); reload(); }
    catch (e: any) { setErro(e.message); setApagar(null); }
  };

  return (
    <>
      <Toolbar>
        <Select label="Competência" value={competencia} onChange={(e) => setCompetencia(e.target.value)}>
          <option value="">Todas</option>
          {competencias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Select>
        <Select label="Unidade" value={unidade} onChange={(e) => setUnidade(e.target.value)}>
          <option value="">Todas</option>
          {dados.unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
        <Select label="Cargo" value={cargo} onChange={(e) => setCargo(e.target.value)}>
          <option value="">Todos</option>
          {dados.cargos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </Select>
        <Input aria-label="Buscar profissional" icon="search" placeholder="Buscar profissional…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1 min-w-[200px] max-w-xs" />
        <Button icon="plus" onClick={() => setModal({})}>Novo vínculo</Button>
      </Toolbar>
      {erro ? <p role="alert" className="text-caption text-danger mb-3">{erro}</p> : null}
      {lista.length === 0 ? <Vazio>Nenhum vínculo para os filtros escolhidos.</Vazio> : (
        <Table>
          <thead><tr><Th>Profissional</Th><Th>Unidade / equipe</Th><Th>Cargo</Th><Th numeric>CH</Th><Th numeric>População</Th><Th numeric>Ações</Th></tr></thead>
          <tbody>
            {lista.map((v) => {
              const fechada = v.competencia_estado === 'encerrada';
              return (
                <tr key={v.id}>
                  <Td><strong>{v.professional_nome}</strong>{!competencia ? <div className="text-caption text-ink-muted">{v.competencia_nome}</div> : null}</Td>
                  <Td>{v.unit_nome}<div className="text-caption text-ink-muted">{v.team_nome ?? 'Geral da unidade'}</div></Td>
                  <Td>{v.cargo_nome}{v.cargo_cbo ? <span className="text-caption text-ink-muted font-mono"> · {v.cargo_cbo}</span> : null}</Td>
                  <Td numeric>{v.carga_horaria}h</Td>
                  <Td numeric>{v.cargo_is_acs === 1 ? (v.acs_populacao ?? 'não informada') : '—'}</Td>
                  <Td numeric>
                    {fechada ? <Badge tone="neutral" icon={false}>Encerrada</Badge> : (
                      <>
                        <IconButton icon={Pencil} label={`Editar vínculo de ${v.professional_nome}`} size="sm" onClick={() => setModal({ vinculo: v })} />
                        <IconButton icon={Trash2} label={`Excluir vínculo de ${v.professional_nome}`} size="sm" onClick={() => setApagar(v)} />
                      </>
                    )}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      {modal ? (
        <VincularProfissionalModal isOpen onClose={() => setModal(null)} vinculo={modal.vinculo} initialCompetenciaId={competencia || activeCompetenciaId}
          competencias={competencias} professionals={dados.profissionais} units={dados.unidades} teams={dados.equipes} cargos={dados.cargos} currentUser={currentUser}
          onSuccess={() => { feedback(modal.vinculo ? 'Vínculo atualizado.' : 'Profissional vinculado. As metas mensais foram geradas.'); reload(); }} />
      ) : null}
      {apagar ? (
        <ConfirmDialog title="Excluir vínculo" message={`Remover ${apagar.professional_nome} de ${apagar.unit_nome} em ${apagar.competencia_nome}? As metas e a produção lançada deste vínculo também serão removidas.`}
          confirmLabel="Excluir vínculo" onConfirm={remover} onCancel={() => setApagar(null)} />
      ) : null}
    </>
  );
}
