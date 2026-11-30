import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, UserMinus, UserPlus } from 'lucide-react';
import { api } from '../../services/api';
import type { Cargo, Competencia, Contract, Equipe, Professional, Unit, Vinculo } from '../../types';
import { Badge } from '../../ui/Badge';
import { Button, IconButton } from '../../ui/Button';
import { Select } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
import { Table, Th, Td } from '../../ui/Table';
import { ProfissionalModal } from '../ProfissionalModal';
import { FormErro, Vazio } from './shared';

interface Props {
  equipe: Equipe;
  unidades: Unit[];
  equipes: Equipe[];
  contracts: Contract[];
  competencias: Competencia[];
  competenciaInicialId?: string;
  onClose: () => void;
  /** Avisa que a composição mudou (para recarregar contagens). */
  onChanged: (msg: string) => void;
}

/** Composição da equipe numa competência: quem está nela, quem pode entrar e quem sai. Um profissional fica em UMA equipe por competência. */
export function EquipeMembrosModal({ equipe, unidades, equipes, contracts, competencias, competenciaInicialId, onClose, onChanged }: Props) {
  const [competenciaId, setCompetenciaId] = useState(competenciaInicialId && competencias.some((c) => c.id === competenciaInicialId) ? competenciaInicialId : competencias[0]?.id ?? '');
  const [vinculos, setVinculos] = useState<Vinculo[] | null>(null);
  const [escolhido, setEscolhido] = useState('');
  const [mover, setMover] = useState<Vinculo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [novo, setNovo] = useState<{ profissionais: Professional[]; cargos: Cargo[] } | null>(null);

  const competencia = competencias.find((c) => c.id === competenciaId);
  const somenteLeitura = !competencia || competencia.estado === 'encerrada';
  const unidade = unidades.find((u) => u.id === equipe.unit_id);
  const nomeEquipe = useMemo(() => new Map(equipes.map((e) => [e.id, e.nome])), [equipes]);

  const carregar = useCallback(async () => {
    if (!competenciaId) { setVinculos([]); return; }
    setVinculos(null);
    try { setVinculos(await api.getVinculos({ competencia_id: competenciaId })); } catch (e: any) { setErro(e.message); setVinculos([]); }
  }, [competenciaId]);
  useEffect(() => { carregar(); }, [carregar]);

  const daUnidade = (vinculos ?? []).filter((v) => v.unit_id === equipe.unit_id);
  const membros = daUnidade.filter((v) => v.team_id === equipe.id);
  const candidatos = daUnidade.filter((v) => v.team_id !== equipe.id);

  const rotulo = (v: Vinculo) => `${v.professional_nome} · ${v.cargo_nome}${v.team_id ? ` (hoje em: ${nomeEquipe.get(v.team_id) ?? v.team_nome ?? 'outra equipe'})` : ''}`;

  const gravar = async (v: Vinculo, teamId: string | null, msg: string) => {
    setOcupado(true); setErro(null);
    try {
      await api.updateVinculo(v.id, { team_id: teamId });
      setEscolhido(''); setMover(null); setAviso(msg); onChanged(msg); await carregar();
    } catch (e: any) { setErro(e.message); setMover(null); } finally { setOcupado(false); }
  };

  const adicionar = () => {
    const v = candidatos.find((c) => c.id === escolhido);
    if (!v) return;
    if (v.team_id) setMover(v); // já está em outra equipe: pede confirmação antes de trocar
    else void gravar(v, equipe.id, `${v.professional_nome} entrou na equipe ${equipe.nome}.`);
  };

  const abrirNovo = async () => {
    setErro(null);
    try {
      const [profissionais, cargos] = await Promise.all([api.getProfissionais(), api.getCargos()]);
      setNovo({ profissionais, cargos });
    } catch (e: any) { setErro(e.message); }
  };

  return (
    <>
      <Modal title={`Profissionais · ${equipe.nome}`} subtitle={`${unidade?.nome ?? equipe.unidade_nome ?? ''} · ${equipe.tipo}${equipe.ine ? ` · INE ${equipe.ine}` : ''}`} size="xl" onClose={onClose}
        footer={<Button variant="secondary" onClick={onClose}>Fechar</Button>}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Select label="Competência" value={competenciaId} onChange={(e) => { setCompetenciaId(e.target.value); setErro(null); setAviso(null); setEscolhido(''); }}>
              {competencias.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.estado === 'encerrada' ? ' (encerrada)' : ''}</option>)}
            </Select>
            {somenteLeitura ? <Badge tone="neutral" icon={Lock}>Somente leitura</Badge> : null}
          </div>
          {aviso ? <div role="status"><Badge tone="success">{aviso}</Badge></div> : null}
          <FormErro msg={erro} />

          {vinculos === null ? <Vazio>Carregando…</Vazio> : membros.length === 0 ? <Vazio>Nenhum profissional nesta equipe na competência.</Vazio> : (
            <Table>
              <thead><tr><Th>Profissional</Th><Th>Cargo</Th><Th numeric>CH</Th>{somenteLeitura ? null : <Th numeric>Ações</Th>}</tr></thead>
              <tbody>
                {membros.map((v) => (
                  <tr key={v.id}>
                    <Td><strong>{v.professional_nome}</strong></Td>
                    <Td>{v.cargo_nome}</Td>
                    <Td numeric>{v.carga_horaria}h</Td>
                    {somenteLeitura ? null : (
                      <Td numeric>
                        <IconButton icon={UserMinus} label={`Remover ${v.professional_nome} da equipe`} size="sm" disabled={ocupado}
                          onClick={() => gravar(v, null, `${v.professional_nome} saiu da equipe e voltou para "Geral da unidade".`)} />
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Table>
          )}

          {somenteLeitura ? null : (
            <div className="flex flex-col gap-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-end gap-3">
                <Select label="Adicionar profissional da unidade" fieldClassName="flex-1 min-w-[260px]" value={escolhido} onChange={(e) => setEscolhido(e.target.value)}>
                  <option value="">{candidatos.length ? 'Selecione…' : 'Todos os profissionais da unidade já estão nesta equipe'}</option>
                  {candidatos.map((v) => <option key={v.id} value={v.id}>{rotulo(v)}</option>)}
                </Select>
                <Button icon={UserPlus} disabled={!escolhido || ocupado} onClick={adicionar}>Adicionar</Button>
                <Button variant="secondary" disabled={ocupado} onClick={abrirNovo}>Vincular novo profissional</Button>
              </div>
              <p className="text-caption text-ink-muted">Cada profissional fica em uma única equipe por competência. Remover da equipe mantém o vínculo, que volta para "Geral da unidade".</p>
            </div>
          )}
        </div>
      </Modal>

      {mover ? (
        <Modal title="Mover de equipe?" size="sm" onClose={() => setMover(null)}
          footer={<><Button variant="secondary" onClick={() => setMover(null)}>Cancelar</Button>
            <Button disabled={ocupado} onClick={() => gravar(mover, equipe.id, `${mover.professional_nome} foi movido para a equipe ${equipe.nome}.`)}>Mover</Button></>}>
          <p className="text-body text-ink">
            <strong>{mover.professional_nome}</strong> está na equipe <strong>{nomeEquipe.get(mover.team_id!) ?? mover.team_nome}</strong>.
            Mover de <strong>{nomeEquipe.get(mover.team_id!) ?? mover.team_nome}</strong> para <strong>{equipe.nome}</strong>? Ele deixa a equipe atual.
          </p>
        </Modal>
      ) : null}

      {novo && competencia ? (
        <ProfissionalModal competencia={competencia} contracts={contracts} unidades={unidades.filter((u) => u.lote_id === unidade?.lote_id)}
          cargos={novo.cargos} profissionais={novo.profissionais} equipes={equipes} unidadeInicial={equipe.unit_id} equipeInicial={equipe.id}
          onClose={() => setNovo(null)} onSaved={(m) => { setAviso(m); onChanged(m); void carregar(); }} />
      ) : null}
    </>
  );
}
