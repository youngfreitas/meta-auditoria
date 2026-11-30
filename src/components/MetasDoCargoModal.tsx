import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type { Cargo, Contract, ContractLot, ImpactoMetasCargo, MetaAvulsa, MetasDoCargo } from '../types';
import { Button, IconButton } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { Table, Th, Td } from '../ui/Table';

interface Props {
  cargo: Cargo;
  contrato: Contract;
  lote: ContractLot;
  onClose: () => void;
  onSaved: (msg: string) => void;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Metas do cargo: marca as metas do plano que o cargo carrega e cadastra metas fora do contrato. */
export function MetasDoCargoModal({ cargo, contrato, lote, onClose, onSaved }: Props) {
  const [dados, setDados] = useState<MetasDoCargo | null>(null);
  const [modeloId, setModeloId] = useState<string | undefined>();
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [avulsas, setAvulsas] = useState<MetaAvulsa[]>([]);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [impacto, setImpacto] = useState<ImpactoMetasCargo | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    setDados(null);
    api.getMetasDoCargo(cargo.id, contrato.id, lote.id, modeloId).then((d) => {
      setDados(d); setModeloId(d.modelo_id ?? undefined);
      setMarcadas(new Set(d.plano.filter((m) => m.ligado).map((m) => m.id)));
      setAvulsas(d.avulsas);
    }).catch((e) => setErro(e.message));
  }, [cargo.id, contrato.id, lote.id, modeloId]);

  const lista = useMemo(() => (dados?.plano ?? []).filter((m) =>
    !busca || norm(`${m.descricao_atividade} ${m.codigo_atividade} ${m.servico ?? ''} ${m.cargo_original_nome ?? ''}`).includes(norm(busca))), [dados, busca]);

  const alternar = (id: string) => setMarcadas((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const corpo = (simular: boolean) => ({ contrato_id: contrato.id, lote_id: lote.id, modelo_id: modeloId!, item_ids: [...marcadas], avulsas, simular });

  const previa = async () => {
    setErro(null); setOcupado(true);
    try { setImpacto(await api.salvarMetasDoCargo(cargo.id, corpo(true))); }
    catch (e: any) { setErro(e.message); } finally { setOcupado(false); }
  };
  const aplicar = async () => {
    setOcupado(true);
    try {
      await api.salvarMetasDoCargo(cargo.id, corpo(false));
      onSaved(`Metas do cargo ${cargo.nome} atualizadas.`); onClose();
    } catch (e: any) { setErro(e.message); setImpacto(null); } finally { setOcupado(false); }
  };

  if (impacto) {
    return (
      <Modal title="Impacto das alterações" subtitle={`${cargo.nome} · Lote ${lote.numero}`} size="lg" onClose={() => setImpacto(null)}
        footer={<><Button variant="secondary" onClick={() => setImpacto(null)} disabled={ocupado}>Voltar</Button>
          <Button onClick={aplicar} disabled={ocupado}>{ocupado ? 'Aplicando…' : 'Aplicar alterações'}</Button></>}>
        <p className="text-body mb-3">
          {impacto.vinculos_afetados} de {impacto.vinculos_considerados} vínculo(s) do cargo nas competências abertas serão alterados
          ({impacto.competencias} competência(s)). Metas removidas são arquivadas: a produção já lançada é preservada.
        </p>
        {impacto.impacto.length === 0 ? <p className="text-body text-ink-muted">Nenhuma meta de profissional será criada ou arquivada.</p> : (
          <Table>
            <thead><tr><Th>Meta</Th><Th numeric>Profissionais que ganham</Th><Th numeric>Profissionais que perdem</Th></tr></thead>
            <tbody>{impacto.impacto.map((i) => <tr key={i.descricao}><Td>{i.descricao}</Td><Td numeric>{i.ganham}</Td><Td numeric>{i.perdem}</Td></tr>)}</tbody>
          </Table>
        )}
      </Modal>
    );
  }

  return (
    <Modal title={`Metas do cargo: ${cargo.nome}`} subtitle={`${contrato.titulo} · Lote ${lote.numero}`} size="xl" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button>
        <Button onClick={previa} disabled={!dados || ocupado || !modeloId}>Aplicar alterações…</Button></>}>
      {erro ? <p role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2 mb-3">{erro}</p> : null}
      {!dados ? <p className="text-body text-ink-muted" role="status">Carregando metas…</p> : (
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <Select label="Versão do plano de trabalho" value={modeloId ?? ''} onChange={(e) => setModeloId(e.target.value)}>
                {dados.modelos.map((m) => <option key={m.id} value={m.id}>{m.versao}</option>)}
              </Select>
              <Input aria-label="Buscar meta" icon="search" placeholder="Buscar meta, serviço ou cargo de origem…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1 min-w-[220px]" />
              <Badge tone="brand" icon={false}>{marcadas.size} meta(s) ligada(s)</Badge>
            </div>
            <div className="max-h-[320px] overflow-auto border border-line rounded-md">
              <Table>
                <thead><tr><Th>Ligar</Th><Th>Meta</Th><Th>Serviço</Th><Th numeric>CH</Th><Th>Período</Th><Th numeric>Ref.</Th></tr></thead>
                <tbody>
                  {lista.map((m) => (
                    <tr key={m.id}>
                      <Td><input type="checkbox" aria-label={`Ligar ${m.descricao_atividade}`} checked={marcadas.has(m.id)} onChange={() => alternar(m.id)} /></Td>
                      <Td>{m.descricao_atividade}<div className="text-caption text-ink-muted">{m.codigo_atividade}{m.cargo_original_nome ? ` · origem: ${m.cargo_original_nome}` : ''}</div></Td>
                      <Td>{m.servico ?? '—'}</Td>
                      <Td numeric>{m.carga_horaria_ref ?? '—'}</Td>
                      <Td className="capitalize">{m.periodicidade}</Td>
                      <Td numeric>{m.quantidade_referencia ?? '—'}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {lista.length === 0 ? <p className="text-body text-ink-muted p-4 text-center">Nenhuma meta encontrada.</p> : null}
            </div>
            <p className="text-caption text-ink-muted">Cada meta continua filtrada pelo serviço da unidade e pela carga horária do vínculo.</p>
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-body-strong text-ink">Metas fora do contrato <Badge tone="warning" icon={false}>fora do contrato</Badge></h3>
              <Button variant="secondary" icon={Plus} onClick={() => setAvulsas((a) => [...a, { descricao: '', periodicidade: 'mensal', quantidade_referencia: '' }])}>Meta fora do contrato</Button>
            </div>
            {avulsas.length === 0 ? <p className="text-caption text-ink-muted">Nenhuma. Valem só para este cargo neste lote.</p> : avulsas.map((a, i) => (
              <div key={a.id ?? i} className="grid grid-cols-1 sm:grid-cols-[1fr_140px_120px_auto] gap-2 items-end">
                <Input label="Descrição" value={a.descricao} onChange={(e) => setAvulsas((l) => l.map((x, j) => (j === i ? { ...x, descricao: e.target.value } : x)))} />
                <Select label="Periodicidade" value={a.periodicidade} onChange={(e) => setAvulsas((l) => l.map((x, j) => (j === i ? { ...x, periodicidade: e.target.value as 'semanal' | 'mensal' } : x)))}>
                  <option value="mensal">Mensal</option><option value="semanal">Semanal</option>
                </Select>
                <Input label="Quantidade" type="number" min={0} value={a.quantidade_referencia ?? ''} onChange={(e) => setAvulsas((l) => l.map((x, j) => (j === i ? { ...x, quantidade_referencia: e.target.value } : x)))} />
                <IconButton icon={Trash2} label="Remover meta fora do contrato" onClick={() => setAvulsas((l) => l.filter((_, j) => j !== i))} />
              </div>
            ))}
          </section>
        </div>
      )}
    </Modal>
  );
}
