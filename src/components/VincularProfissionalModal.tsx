import React, { useEffect, useMemo, useState } from 'react';
import { Competencia, Professional, Unit, Team, Cargo, User, Vinculo } from '../types';
import { api } from '../services/api';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';

interface VincularProfissionalModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Quando informado, o modal edita este vínculo (competência e profissional travados). */
  vinculo?: Vinculo;
  initialProfessionalId?: string;
  initialCompetenciaId?: string;
  competencias: Competencia[];
  professionals: Professional[];
  units: Unit[];
  teams: Team[];
  cargos: Cargo[];
  currentUser: User | null;
  onSuccess: () => void;
}

export const VincularProfissionalModal: React.FC<VincularProfissionalModalProps> = ({
  isOpen, onClose, vinculo, initialProfessionalId, initialCompetenciaId,
  competencias, professionals, units, teams, cargos, onSuccess,
}) => {
  const editando = !!vinculo;
  const abertas = useMemo(() => competencias.filter((c) => c.estado !== 'encerrada'), [competencias]);

  const [profId, setProfId] = useState(vinculo?.professional_id || initialProfessionalId || professionals[0]?.id || '');
  const [compId, setCompId] = useState(
    vinculo?.competencia_id || (abertas.find((c) => c.id === initialCompetenciaId)?.id ?? abertas[0]?.id ?? ''));
  const [unitId, setUnitId] = useState(vinculo?.unit_id || units[0]?.id || '');
  const [teamId, setTeamId] = useState(vinculo?.team_id || '');
  const [cargoId, setCargoId] = useState(vinculo?.cargo_id || cargos[0]?.id || '');
  const [ch, setCh] = useState<number>(vinculo?.carga_horaria || 40);
  const [pop, setPop] = useState<string>(vinculo?.acs_populacao != null ? String(vinculo.acs_populacao) : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unitTeams = teams.filter((t) => t.unit_id === unitId);
  const cargo = cargos.find((c) => c.id === cargoId);
  const isAcs = cargo ? cargo.is_acs === 1 : false;

  // Ao trocar de unidade, a equipe deve pertencer a ela.
  useEffect(() => {
    if (teamId && !unitTeams.some((t) => t.id === teamId)) setTeamId(unitTeams[0]?.id ?? '');
  }, [unitId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profId || !compId || !unitId || !cargoId) { setError('Preencha todos os campos obrigatórios.'); return; }
    try {
      setLoading(true); setError(null);
      const populacao = isAcs && pop.trim() !== '' ? Math.max(0, parseInt(pop, 10)) : null;
      if (vinculo) {
        await api.updateVinculo(vinculo.id, { unit_id: unitId, team_id: teamId || null, cargo_id: cargoId, carga_horaria: ch, acs_populacao: isAcs ? populacao : null });
      } else {
        await api.createVinculo({ competencia_id: compId, professional_id: profId, unit_id: unitId, team_id: teamId || null, cargo_id: cargoId, carga_horaria: ch, acs_populacao: isAcs ? populacao : null });
      }
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao salvar vínculo');
    } finally { setLoading(false); }
  };

  return (
    <Modal open={isOpen} onClose={onClose} size="md"
      title={editando ? 'Editar vínculo' : 'Vincular profissional'}
      subtitle={editando ? `${vinculo!.professional_nome} · ${vinculo!.competencia_nome}` : 'Lotação mensal em unidade, equipe e cargo'}
      footer={<><Button variant="secondary" onClick={onClose} disabled={loading}>Cancelar</Button><Button type="submit" form="form-vinculo" disabled={loading}>{loading ? 'Salvando…' : editando ? 'Salvar alterações' : 'Confirmar vínculo'}</Button></>}>
      <form id="form-vinculo" onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error ? <p role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2">{error}</p> : null}
        <Select label="Profissional" required disabled={editando} value={profId} onChange={(e) => setProfId(e.target.value)}>
          {professionals.map((p) => <option key={p.id} value={p.id}>{p.nome_completo}{p.situacao === 'inativo' ? ' (inativo)' : ''}</option>)}
        </Select>
        <Select label="Competência" required disabled={editando} value={compId} onChange={(e) => setCompId(e.target.value)}>
          {(editando ? competencias.filter((c) => c.id === compId) : abertas).map((c) => (
            <option key={c.id} value={c.id}>{c.nome} ({c.estado === 'aberta' ? 'Aberta' : 'Em preparação'})</option>
          ))}
        </Select>
        <Select label="Unidade de saúde" required value={unitId} onChange={(e) => setUnitId(e.target.value)}>
          {units.map((u) => <option key={u.id} value={u.id}>{u.nome}{u.cnes ? ` (CNES ${u.cnes})` : ''}</option>)}
        </Select>
        <Select label="Equipe" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
          <option value="">Geral da unidade (sem equipe)</option>
          {unitTeams.map((t) => <option key={t.id} value={t.id}>{t.nome} ({t.tipo}){t.ine ? ` · INE ${t.ine}` : ''}</option>)}
        </Select>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select label="Cargo / CBO" required value={cargoId} onChange={(e) => setCargoId(e.target.value)}>
            {cargos.map((c) => <option key={c.id} value={c.id}>{c.nome}{c.cbo ? ` (CBO ${c.cbo})` : ''}</option>)}
          </Select>
          <Select label="Carga horária semanal" value={ch} onChange={(e) => setCh(parseInt(e.target.value, 10))}>
            {[40, 30, 20].map((h) => <option key={h} value={h}>{h} horas</option>)}
          </Select>
        </div>
        {isAcs ? (
          <Input type="number" min={0} label="População vinculada ao ACS (habitantes)" placeholder="Em branco = não informada"
            hint="Vazio é preservado como não informado (diferente de zero)." value={pop} onChange={(e) => setPop(e.target.value)} />
        ) : null}
        {editando ? <p className="text-caption text-ink-muted">Trocar o cargo regenera as metas do vínculo; só é possível enquanto não houver produção lançada.</p> : null}
      </form>
    </Modal>
  );
};
