import { useMemo, useState } from 'react';
import { FileSignature } from 'lucide-react';
import { api } from '../services/api';
import type { Cargo, Competencia, Contract, Equipe, MetaPrevia, Professional, Unit } from '../types';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { ConfirmarMetasModal } from './ConfirmarMetasModal';
import { EnquadramentosModal } from './cadastros/EnquadramentosModal';

export interface VinculoEdicao {
  vinculo_id: string;
  professional_id: string;
  nome: string;
  unit_id: string;
  cargo_id: string;
  carga_horaria: number;
  acs_populacao: number | null;
  team_id?: string | null;
}

interface Props {
  competencia: Competencia;
  contracts: Contract[];
  /** Unidades do lote (o lote é fixo no acompanhamento). */
  unidades: Unit[];
  cargos: Cargo[];
  profissionais: Professional[];
  unidadeInicial?: string;
  /** Equipes das unidades (o profissional pode ficar "Geral da unidade", sem equipe). */
  equipes?: Equipe[];
  /** Equipe já escolhida ao incluir (ex.: aberto a partir da composição de uma equipe). */
  equipeInicial?: string;
  edicao?: VinculoEdicao;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

/** Inclui um profissional no lote (ou edita o vínculo): nome, unidade, cargo, carga horária, população e situação. */
export function ProfissionalModal({ competencia, contracts, unidades, cargos, profissionais, unidadeInicial, equipes = [], equipeInicial, edicao, onClose, onSaved }: Props) {
  const editando = !!edicao;
  const [modo, setModo] = useState<'existente' | 'novo'>('existente');
  const [profId, setProfId] = useState(edicao?.professional_id ?? '');
  const [nome, setNome] = useState('');
  const [unitId, setUnitId] = useState(edicao?.unit_id ?? unidadeInicial ?? unidades[0]?.id ?? '');
  const [teamId, setTeamId] = useState(edicao?.team_id ?? equipeInicial ?? '');
  const [cargoId, setCargoId] = useState(edicao?.cargo_id ?? cargos[0]?.id ?? '');
  const [ch, setCh] = useState<number>(edicao?.carga_horaria ?? 40);
  const [pop, setPop] = useState<string>(edicao?.acs_populacao != null ? String(edicao.acs_populacao) : '');
  const atual = profissionais.find((p) => p.id === (edicao?.professional_id ?? profId));
  const [situacao, setSituacao] = useState<'ativo' | 'inativo'>(atual?.situacao ?? 'ativo');
  const [erro, setErro] = useState<string | null>(null);
  const [etapa, setEtapa] = useState<'form' | 'confirmar'>('form');
  const [previa, setPrevia] = useState<{ metas: MetaPrevia[]; arquivadas: { descricao: string }[] } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [enquadrar, setEnquadrar] = useState(false);

  const equipesDaUnidade = equipes.filter((e) => e.unit_id === unitId);
  const cargo = cargos.find((c) => c.id === cargoId);
  const isAcs = cargo ? cargo.is_acs === 1 : false;
  const ordenados = useMemo(() => [...profissionais].sort((a, b) => a.nome_completo.localeCompare(b.nome_completo, 'pt-BR')), [profissionais]);
  const encerrada = competencia.estado === 'encerrada';

  const continuar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (!unitId || !cargoId) return setErro('Escolha a unidade e o cargo.');
    if (!editando && modo === 'existente' && !profId) return setErro('Escolha o profissional.');
    if (!editando && modo === 'novo' && !nome.trim()) return setErro('Informe o nome do profissional.');
    setEtapa('confirmar'); setPrevia(null);
    try {
      setPrevia(await api.getPreviaMetas({ competencia_id: competencia.id, unit_id: unitId, cargo_id: cargoId, carga_horaria: ch, vinculo_id: edicao?.vinculo_id }));
    } catch (err: any) { setErro(err.message); setEtapa('form'); }
  };

  const salvar = async () => {
    setSalvando(true); setErro(null);
    try {
      const equipeValida = equipesDaUnidade.some((e) => e.id === teamId) ? teamId : '';
      const populacao = isAcs && pop.trim() !== '' ? Math.max(0, parseInt(pop, 10)) : null;
      let pid = edicao?.professional_id ?? profId;
      if (!editando && modo === 'novo') {
        const r: any = await api.createOrUpdateProfissional({ nome_completo: nome.trim(), situacao });
        pid = r.id;
      } else if (atual && atual.situacao !== situacao) {
        await api.createOrUpdateProfissional({ id: atual.id, nome_completo: atual.nome_completo, situacao });
      }
      if (editando) {
        await api.updateVinculo(edicao!.vinculo_id, { unit_id: unitId, cargo_id: cargoId, carga_horaria: ch, acs_populacao: isAcs ? populacao : null, team_id: equipeValida || null });
      } else {
        await api.createVinculo({ competencia_id: competencia.id, professional_id: pid, unit_id: unitId, cargo_id: cargoId, carga_horaria: ch, acs_populacao: isAcs ? populacao : null, team_id: equipeValida || null });
      }
      onSaved(editando ? 'Vínculo atualizado.' : 'Profissional incluído; as metas do cargo foram carregadas.');
      onClose();
    } catch (err: any) {
      setErro(err.message || 'Erro ao salvar'); setEtapa('form');
    } finally { setSalvando(false); }
  };

  if (etapa === 'confirmar') {
    const quem = editando ? edicao!.nome : modo === 'novo' ? nome.trim() : atual?.nome_completo ?? '';
    return (
      <ConfirmarMetasModal titulo={`${quem} · ${cargo?.nome ?? ''} · ${ch}h`} metas={previa?.metas ?? []} arquivadas={previa?.arquivadas}
        carregando={!previa} salvando={salvando} onConfirmar={salvar} onVoltar={() => setEtapa('form')} />
    );
  }

  return (
    <>
      <Modal title={editando ? 'Editar profissional' : 'Incluir profissional'} subtitle={`${competencia.nome} · lote fixo`} size="md" onClose={onClose}
        footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form="form-profissional" disabled={encerrada}>Continuar</Button></>}>
        <form id="form-profissional" onSubmit={continuar} className="flex flex-col gap-4">
          {erro ? <p role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2">{erro}</p> : null}
          {encerrada ? <p className="text-body text-warning">Competência encerrada: não é possível alterar vínculos.</p> : null}
          {editando ? (
            <Input label="Profissional" value={edicao!.nome} disabled readOnly />
          ) : (
            <>
              <div role="radiogroup" aria-label="Profissional" className="flex gap-4 text-body">
                <label className="flex items-center gap-2"><input type="radio" checked={modo === 'existente'} onChange={() => setModo('existente')} /> Já cadastrado</label>
                <label className="flex items-center gap-2"><input type="radio" checked={modo === 'novo'} onChange={() => setModo('novo')} /> Novo</label>
              </div>
              {modo === 'existente' ? (
                <Select label="Profissional" required value={profId} onChange={(e) => { setProfId(e.target.value); const p = profissionais.find((x) => x.id === e.target.value); if (p) setSituacao(p.situacao); }}>
                  <option value="">Selecione…</option>
                  {ordenados.map((p) => <option key={p.id} value={p.id}>{p.nome_completo}{p.situacao === 'inativo' ? ' (inativo)' : ''}</option>)}
                </Select>
              ) : (
                <Input label="Nome completo" required value={nome} onChange={(e) => setNome(e.target.value)} autoFocus />
              )}
            </>
          )}
          <Select label="Unidade de saúde" required value={unitId} onChange={(e) => { setUnitId(e.target.value); setTeamId(''); }}>
            {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}{u.cnes ? ` (CNES ${u.cnes})` : ''}</option>)}
          </Select>
          {equipesDaUnidade.length > 0 ? (
            <Select label="Equipe" hint="Cada profissional fica em uma única equipe por competência." value={equipesDaUnidade.some((e) => e.id === teamId) ? teamId : ''} onChange={(e) => setTeamId(e.target.value)}>
              <option value="">Geral da unidade (sem equipe)</option>
              {equipesDaUnidade.map((e) => <option key={e.id} value={e.id}>{e.nome} ({e.tipo})</option>)}
            </Select>
          ) : null}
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
          {(editando || modo === 'novo' || profId) ? (
            <Select label="Situação do profissional" value={situacao} onChange={(e) => setSituacao(e.target.value as 'ativo' | 'inativo')}>
              <option value="ativo">Ativo</option><option value="inativo">Inativo</option>
            </Select>
          ) : null}
          {atual ? (
            <div><Button type="button" variant="secondary" icon={FileSignature} onClick={() => setEnquadrar(true)}>Enquadramentos contratuais</Button></div>
          ) : null}
          {editando ? <p className="text-caption text-ink-muted">Trocar o cargo arquiva as metas antigas (a produção já lançada é preservada) e carrega as metas do novo cargo.</p> : null}
        </form>
      </Modal>
      {enquadrar && atual ? <EnquadramentosModal profissional={atual} contracts={contracts} onClose={() => setEnquadrar(false)} /> : null}
    </>
  );
}
