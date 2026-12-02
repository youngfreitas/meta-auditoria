import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import type { Unit } from '../../types';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
import { Badge } from '../../ui/Badge';
import { Table, Th, Td } from '../../ui/Table';
import { SERVICOS_PLANO } from '../../domain/planoTrabalho';
import { validarCnes } from '../../domain/cnes';
import { FormErro, Toolbar, Vazio, norm, type TabProps } from './shared';

export function UnidadesTab({ dados, contracts, reload, feedback, excluir, filtroInicial, loteFixoId, onEquipesDaUnidade }: TabProps) {
  const [busca, setBusca] = useState(filtroInicial ?? '');
  const [form, setForm] = useState<Partial<Unit> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroCnes, setErroCnes] = useState<string | null>(null);
  const lotes = contracts.flatMap((c) => (c.lots ?? []).map((l) => ({ ...l, contrato: c.titulo })));
  const lista = dados.unidades.filter((u) => norm(u.nome).includes(norm(busca)) || (u.cnes ?? '').includes(busca));

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const v = validarCnes(form.cnes);
    if (v.erro !== null) { setErroCnes(v.erro); return; }
    setErroCnes(null);
    try {
      await api.createOrUpdateUnidade({ ...form, cnes: v.cnes } as any);
      setForm(null); setErro(null); feedback('Unidade salva com sucesso.'); reload();
    } catch (err: any) { setErro(err.message); }
  };

  return (
    <>
      <Toolbar>
        <Input aria-label="Buscar unidade" icon="search" placeholder="Buscar por nome ou CNES…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1 min-w-[220px] max-w-sm" />
        <Button icon="plus" onClick={() => { setErro(null); setErroCnes(null); setForm({ situacao: 'ativo', lote_id: loteFixoId ?? lotes[0]?.id, tipo_servico: 'Atenção Básica' }); }}>Nova unidade</Button>
      </Toolbar>
      {lista.length === 0 ? <Vazio>Nenhuma unidade encontrada.</Vazio> : (
        <Table>
          <thead><tr><Th>Estabelecimento</Th><Th>CNES</Th><Th>Tipo de serviço</Th><Th>Lote</Th><Th numeric>Equipes</Th><Th>Situação</Th><Th numeric>Ações</Th></tr></thead>
          <tbody>
            {lista.map((u) => (
              <tr key={u.id}>
                <Td><strong>{u.nome}</strong></Td>
                <Td className="font-mono">{u.cnes || <Badge tone="warning">CNES pendente</Badge>}</Td>
                <Td>{u.tipo_servico}</Td>
                <Td>Lote {u.lote_numero} · {u.lote_area}</Td>
                <Td numeric>
                  {onEquipesDaUnidade ? (
                    <button type="button" className="text-accent-ink font-semibold hover:underline" aria-label={`Ver equipes de ${u.nome}`} onClick={() => onEquipesDaUnidade(u)}>
                      {dados.equipes.filter((e) => e.unit_id === u.id).length}
                    </button>
                  ) : dados.equipes.filter((e) => e.unit_id === u.id).length}
                </Td>
                <Td><Badge tone={u.situacao === 'ativo' ? 'success' : 'neutral'} icon={u.situacao === 'ativo' ? undefined : false}>{u.situacao === 'ativo' ? 'Ativa' : 'Inativa'}</Badge></Td>
                <Td numeric>
                  <IconButton icon={Pencil} label={`Editar ${u.nome}`} size="sm" onClick={() => { setErro(null); setErroCnes(u.cnes ? null : 'CNES pendente: informe o CNES da unidade para salvar.'); setForm(u); }} />
                  <IconButton icon={Trash2} label={`Excluir ${u.nome}`} size="sm" onClick={() => excluir({ tipo: 'unidade', id: u.id, nome: u.nome })} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {form ? (
        <Modal title={form.id ? 'Editar unidade' : 'Nova unidade'} onClose={() => setForm(null)}
          footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" form="form-unidade">Salvar</Button></>}>
          <form id="form-unidade" onSubmit={salvar} className="flex flex-col gap-4">
            <Input label="Nome do estabelecimento" required value={form.nome ?? ''} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            <Input label="CNES (7 dígitos)" required inputMode="numeric" maxLength={7} className="font-mono" value={form.cnes ?? ''} error={erroCnes ?? undefined}
              onChange={(e) => { setForm({ ...form, cnes: e.target.value.replace(/\D/g, '') }); setErroCnes(null); }}
              onBlur={() => { const v = validarCnes(form.cnes); if (v.cnes) setForm({ ...form, cnes: v.cnes }); }} />
            <Select label="Lote contratual" disabled={!!loteFixoId} value={form.lote_id ?? ''} onChange={(e) => setForm({ ...form, lote_id: e.target.value })}>
              {lotes.map((l) => <option key={l.id} value={l.id}>Lote {l.numero} · {l.area} ({l.contrato})</option>)}
            </Select>
            <Select label="Serviço do plano de trabalho (define as metas dos vínculos)" value={form.servico_plano ?? ''} onChange={(e) => setForm({ ...form, servico_plano: e.target.value || null })}>
              <option value="">Não definido{form.lote_id === 'lote-1' ? ' (será tratada como APS)' : ''}</option>
              {SERVICOS_PLANO.filter((sv) => !form.lote_id || sv.lote_id === form.lote_id).map((sv) => <option key={sv.codigo} value={sv.codigo}>{sv.nome}</option>)}
            </Select>
            <Input label="Tipo de serviço" value={form.tipo_servico ?? ''} onChange={(e) => setForm({ ...form, tipo_servico: e.target.value })} />
            <Select label="Situação" value={form.situacao ?? 'ativo'} onChange={(e) => setForm({ ...form, situacao: e.target.value as any })}>
              <option value="ativo">Ativa</option><option value="inativo">Inativa</option>
            </Select>
            <FormErro msg={erro} />
          </form>
        </Modal>
      ) : null}
    </>
  );
}
