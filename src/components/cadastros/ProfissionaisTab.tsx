import { useState } from 'react';
import { Pencil, Trash2, Link2, FileSignature } from 'lucide-react';
import { api } from '../../services/api';
import type { Professional } from '../../types';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
import { Badge } from '../../ui/Badge';
import { Table, Th, Td } from '../../ui/Table';
import { FormErro, Toolbar, Vazio, norm, type TabProps } from './shared';
import { EnquadramentosModal } from './EnquadramentosModal';
import { VincularProfissionalModal } from '../VincularProfissionalModal';

export function ProfissionaisTab({ dados, contracts, competencias, activeCompetenciaId, currentUser, reload, feedback, excluir, filtroInicial }: TabProps) {
  const [busca, setBusca] = useState(filtroInicial ?? '');
  const [situacao, setSituacao] = useState('');
  const [form, setForm] = useState<Partial<Professional> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [vincular, setVincular] = useState<{ profId?: string } | null>(null);
  const [enquadrar, setEnquadrar] = useState<Professional | null>(null);
  const lista = dados.profissionais.filter((p) => norm(p.nome_completo).includes(norm(busca)) && (!situacao || p.situacao === situacao));

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    try {
      await api.createOrUpdateProfissional({ id: form.id, nome_completo: form.nome_completo ?? '', situacao: form.situacao });
      setForm(null); setErro(null); feedback('Profissional salvo com sucesso.'); reload();
    } catch (err: any) { setErro(err.message); }
  };

  return (
    <>
      <Toolbar>
        <Input aria-label="Buscar profissional" icon="search" placeholder="Buscar profissional por nome…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1 min-w-[220px] max-w-sm" />
        <Select aria-label="Filtrar por situação" value={situacao} onChange={(e) => setSituacao(e.target.value)}>
          <option value="">Todas as situações</option><option value="ativo">Ativos</option><option value="inativo">Inativos</option>
        </Select>
        <Button variant="secondary" icon={Link2} onClick={() => setVincular({})}>Vincular</Button>
        <Button icon="plus" onClick={() => { setErro(null); setForm({ situacao: 'ativo' }); }}>Novo profissional</Button>
      </Toolbar>
      {lista.length === 0 ? <Vazio>Nenhum profissional encontrado.</Vazio> : (
        <Table>
          <thead><tr><Th>Profissional</Th><Th numeric>Vínculos</Th><Th numeric>Enquadramentos</Th><Th>Situação</Th><Th numeric>Ações</Th></tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id}>
                <Td><strong>{p.nome_completo}</strong></Td>
                <Td numeric>{p.vinculos_count ?? 0}</Td>
                <Td numeric>{p.enquadramentos_count ?? 0}</Td>
                <Td><Badge tone={p.situacao === 'ativo' ? 'success' : 'neutral'} icon={p.situacao === 'ativo' ? undefined : false}>{p.situacao === 'ativo' ? 'Ativo' : 'Inativo'}</Badge></Td>
                <Td numeric>
                  <IconButton icon={Link2} label={`Vincular ${p.nome_completo}`} size="sm" onClick={() => setVincular({ profId: p.id })} />
                  <IconButton icon={FileSignature} label={`Enquadramento contratual de ${p.nome_completo}`} size="sm" onClick={() => setEnquadrar(p)} />
                  <IconButton icon={Pencil} label={`Editar ${p.nome_completo}`} size="sm" onClick={() => { setErro(null); setForm(p); }} />
                  <IconButton icon={Trash2} label={`Excluir ${p.nome_completo}`} size="sm" onClick={() => excluir({ tipo: 'profissional', id: p.id, nome: p.nome_completo })} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {form ? (
        <Modal title={form.id ? 'Editar profissional' : 'Novo profissional'} onClose={() => setForm(null)}
          footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" form="form-prof">Salvar</Button></>}>
          <form id="form-prof" onSubmit={salvar} className="flex flex-col gap-4">
            <Input label="Nome completo" required value={form.nome_completo ?? ''} onChange={(e) => setForm({ ...form, nome_completo: e.target.value })} />
            <Select label="Situação" value={form.situacao ?? 'ativo'} onChange={(e) => setForm({ ...form, situacao: e.target.value as any })}>
              <option value="ativo">Ativo</option><option value="inativo">Inativo</option>
            </Select>
            <FormErro msg={erro} />
          </form>
        </Modal>
      ) : null}
      {vincular ? (
        <VincularProfissionalModal isOpen onClose={() => setVincular(null)} initialProfessionalId={vincular.profId} initialCompetenciaId={activeCompetenciaId}
          competencias={competencias} professionals={dados.profissionais} units={dados.unidades} teams={dados.equipes} cargos={dados.cargos} currentUser={currentUser}
          onSuccess={() => { feedback('Profissional vinculado. As metas mensais foram geradas.'); reload(); }} />
      ) : null}
      {enquadrar ? <EnquadramentosModal profissional={enquadrar} contracts={contracts} onClose={() => { setEnquadrar(null); reload(); }} /> : null}
    </>
  );
}
