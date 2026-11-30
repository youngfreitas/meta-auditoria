import { useState } from 'react';
import { ListChecks, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import type { Cargo } from '../../types';
import { CBO_ACS } from '../../domain/acs';
import { Button, IconButton } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
import { Badge } from '../../ui/Badge';
import { Table, Th, Td } from '../../ui/Table';
import { FormErro, Toolbar, Vazio, norm, type TabProps } from './shared';

export function CargosTab({ dados, reload, feedback, excluir, filtroInicial, onMetasCargo }: TabProps) {
  const [busca, setBusca] = useState(filtroInicial ?? '');
  const [form, setForm] = useState<Partial<Cargo> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const lista = dados.cargos.filter((c) => norm(c.nome).includes(norm(busca)) || (c.cbo ?? '').includes(busca));

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    try {
      await api.salvarCargo({ id: form.id, nome: form.nome ?? '', cbo: form.cbo ?? '' });
      setForm(null); setErro(null); feedback('Cargo salvo com sucesso.'); reload();
    } catch (err: any) { setErro(err.message); }
  };

  return (
    <>
      <Toolbar>
        <Input aria-label="Buscar cargo" icon="search" placeholder="Buscar por nome ou CBO…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1 min-w-[220px] max-w-sm" />
        <Button icon="plus" onClick={() => { setErro(null); setForm({}); }}>Novo cargo</Button>
      </Toolbar>
      {lista.length === 0 ? <Vazio>Nenhum cargo encontrado.</Vazio> : (
        <Table>
          <thead><tr><Th>Cargo</Th><Th>CBO</Th><Th>População vinculada</Th><Th numeric>Ações</Th></tr></thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <Td><strong>{c.nome}</strong></Td>
                <Td className="font-mono">{c.cbo || '—'}</Td>
                <Td>{c.is_acs === 1 ? <Badge tone="success">ACS · habilitada</Badge> : <span className="text-ink-muted">Não se aplica</span>}</Td>
                <Td numeric>
                  {onMetasCargo ? <IconButton icon={ListChecks} label={`Metas do cargo ${c.nome}`} size="sm" onClick={() => onMetasCargo(c)} /> : null}
                  <IconButton icon={Pencil} label={`Editar ${c.nome}`} size="sm" onClick={() => { setErro(null); setForm(c); }} />
                  <IconButton icon={Trash2} label={`Excluir ${c.nome}`} size="sm" onClick={() => excluir({ tipo: 'cargo', id: c.id, nome: c.nome })} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {form ? (
        <Modal title={form.id ? 'Editar cargo' : 'Novo cargo'} onClose={() => setForm(null)}
          footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" form="form-cargo">Salvar</Button></>}>
          <form id="form-cargo" onSubmit={salvar} className="flex flex-col gap-4">
            <Input label="Nome do cargo" required value={form.nome ?? ''} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            <Input label="CBO (6 dígitos)" required inputMode="numeric" maxLength={6} pattern="\d{6}" className="font-mono" value={form.cbo ?? ''}
              onChange={(e) => setForm({ ...form, cbo: e.target.value.replace(/\D/g, '') })}
              hint={`População vinculada habilitada automaticamente somente para ACS (CBO ${CBO_ACS})`} />
            <FormErro msg={erro} />
          </form>
        </Modal>
      ) : null}
    </>
  );
}
