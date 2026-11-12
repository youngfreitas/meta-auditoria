import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import type { Team } from '../../types';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
import { Badge } from '../../ui/Badge';
import { Table, Th, Td } from '../../ui/Table';
import { FormErro, Toolbar, Vazio, norm, type TabProps } from './shared';

export function EquipesTab({ dados, reload, feedback, excluir, filtroInicial }: TabProps) {
  const [busca, setBusca] = useState(filtroInicial ?? '');
  const [unidade, setUnidade] = useState('');
  const [form, setForm] = useState<Partial<Team> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const lista = dados.equipes.filter((t) => (!unidade || t.unit_id === unidade)
    && (norm(t.nome).includes(norm(busca)) || (t.ine ?? '').includes(busca)));

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    try {
      await api.createOrUpdateEquipe(form as any);
      setForm(null); setErro(null); feedback('Equipe salva com sucesso.'); reload();
    } catch (err: any) { setErro(err.message); }
  };

  return (
    <>
      <Toolbar>
        <Input aria-label="Buscar equipe" icon="search" placeholder="Buscar por nome ou INE…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1 min-w-[220px] max-w-sm" />
        <Select aria-label="Filtrar por unidade" value={unidade} onChange={(e) => setUnidade(e.target.value)}>
          <option value="">Todas as unidades</option>
          {dados.unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
        <Button icon="plus" onClick={() => { setErro(null); setForm({ tipo: 'ESF', unit_id: unidade || dados.unidades[0]?.id }); }}>Nova equipe</Button>
      </Toolbar>
      {lista.length === 0 ? <Vazio>Nenhuma equipe encontrada.</Vazio> : (
        <Table>
          <thead><tr><Th>Equipe</Th><Th>Unidade</Th><Th>Tipo</Th><Th>INE</Th><Th>Código local</Th><Th numeric>Ações</Th></tr></thead>
          <tbody>
            {lista.map((t) => (
              <tr key={t.id}>
                <Td><strong>{t.nome}</strong></Td>
                <Td>{t.unidade_nome}</Td>
                <Td><Badge tone="brand" icon={false}>{t.tipo}</Badge></Td>
                <Td className="font-mono">{t.ine || '—'}</Td>
                <Td>{t.codigo_local || '—'}</Td>
                <Td numeric>
                  <IconButton icon={Pencil} label={`Editar ${t.nome}`} size="sm" onClick={() => { setErro(null); setForm(t); }} />
                  <IconButton icon={Trash2} label={`Excluir ${t.nome}`} size="sm" onClick={() => excluir({ tipo: 'equipe', id: t.id, nome: t.nome })} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {form ? (
        <Modal title={form.id ? 'Editar equipe' : 'Nova equipe'} onClose={() => setForm(null)}
          footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" form="form-equipe">Salvar</Button></>}>
          <form id="form-equipe" onSubmit={salvar} className="flex flex-col gap-4">
            <Input label="Nome da equipe" required value={form.nome ?? ''} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            <Select label="Unidade" value={form.unit_id ?? ''} onChange={(e) => setForm({ ...form, unit_id: e.target.value })}>
              {dados.unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <Input label="INE (10 dígitos)" maxLength={10} className="font-mono" value={form.ine ?? ''} onChange={(e) => setForm({ ...form, ine: e.target.value })} />
              <Select label="Tipo" value={form.tipo ?? 'ESF'} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                {['ESF', 'ESB', 'eMulti', 'EMAD', 'Outro'].map((t) => <option key={t}>{t}</option>)}
              </Select>
            </div>
            <Input label="Código local (opcional)" value={form.codigo_local ?? ''} onChange={(e) => setForm({ ...form, codigo_local: e.target.value })} />
            <FormErro msg={erro} />
          </form>
        </Modal>
      ) : null}
    </>
  );
}
