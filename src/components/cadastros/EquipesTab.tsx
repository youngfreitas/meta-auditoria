import { Fragment, useMemo, useState } from 'react';
import { Pencil, Trash2, Users } from 'lucide-react';
import { api } from '../../services/api';
import type { Equipe } from '../../types';
import { TIPOS_EQUIPE } from '../../domain/equipes';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
import { Badge } from '../../ui/Badge';
import { Table, Th, Td } from '../../ui/Table';
import { EquipeMembrosModal } from './EquipeMembrosModal';
import { FormErro, Toolbar, Vazio, norm, type TabProps } from './shared';

/** Equipes por unidade (uma unidade pode ter várias) e a composição de cada uma na competência. */
export function EquipesTab({ dados, competencias, activeCompetenciaId, contracts, reload, feedback, excluir, filtroInicial }: TabProps) {
  const [busca, setBusca] = useState(filtroInicial ?? '');
  const [unidadeFiltro, setUnidadeFiltro] = useState('');
  const [form, setForm] = useState<Partial<Equipe> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [membros, setMembros] = useState<Equipe | null>(null);

  const membrosPorEquipe = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of dados.vinculos) {
      if (v.team_id && v.competencia_id === activeCompetenciaId) m.set(v.team_id, (m.get(v.team_id) ?? 0) + 1);
    }
    return m;
  }, [dados.vinculos, activeCompetenciaId]);

  const lista = dados.equipes.filter((e) =>
    (!unidadeFiltro || e.unit_id === unidadeFiltro)
    && (norm(e.nome).includes(norm(busca)) || norm(e.unidade_nome).includes(norm(busca)) || (e.ine ?? '').includes(busca)));
  const porUnidade = useMemo(() => {
    const g = new Map<string, { nome: string; equipes: Equipe[] }>();
    for (const e of lista) {
      if (!g.has(e.unit_id)) g.set(e.unit_id, { nome: e.unidade_nome ?? e.unit_id, equipes: [] });
      g.get(e.unit_id)!.equipes.push(e);
    }
    return [...g.values()];
  }, [lista]);

  const salvar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!form) return;
    try {
      await api.createOrUpdateEquipe(form as any);
      setForm(null); setErro(null); feedback('Equipe salva com sucesso.'); reload();
    } catch (err: any) { setErro(err.message); }
  };

  const unidadesAtivas = dados.unidades.filter((u) => u.situacao === 'ativo');

  return (
    <>
      <Toolbar>
        <Input aria-label="Buscar equipe" icon="search" placeholder="Buscar por equipe, unidade ou INE…" value={busca} onChange={(e) => setBusca(e.target.value)} fieldClassName="flex-1 min-w-[220px] max-w-sm" />
        <Select aria-label="Filtrar por unidade" value={unidadeFiltro} onChange={(e) => setUnidadeFiltro(e.target.value)}>
          <option value="">Todas as unidades</option>
          {dados.unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </Select>
        <Button icon="plus" disabled={unidadesAtivas.length === 0}
          onClick={() => { setErro(null); setForm({ unit_id: unidadeFiltro || unidadesAtivas[0]?.id, tipo: 'ESF' }); }}>Nova equipe</Button>
      </Toolbar>
      {lista.length === 0 ? <Vazio>Nenhuma equipe encontrada.</Vazio> : (
        <Table>
          <thead><tr><Th>Equipe</Th><Th>Tipo</Th><Th>INE</Th><Th numeric>Profissionais</Th><Th numeric>Ações</Th></tr></thead>
          <tbody>
            {porUnidade.map((g) => (
              <Fragment key={g.nome}>
                <tr><td colSpan={5} className="bg-surface-sunken text-caption font-semibold text-ink px-3 py-2">{g.nome}</td></tr>
                {g.equipes.map((e) => (
                  <tr key={e.id}>
                    <Td><strong>{e.nome}</strong></Td>
                    <Td><Badge tone="brand" icon={false}>{e.tipo}</Badge></Td>
                    <Td className="font-mono">{e.ine || '—'}</Td>
                    <Td numeric>{membrosPorEquipe.get(e.id) ?? 0}</Td>
                    <Td numeric>
                      <IconButton icon={Users} label={`Profissionais de ${e.nome}`} size="sm" onClick={() => setMembros(e)} />
                      <IconButton icon={Pencil} label={`Editar ${e.nome}`} size="sm" onClick={() => { setErro(null); setForm(e); }} />
                      <IconButton icon={Trash2} label={`Excluir ${e.nome}`} size="sm" onClick={() => excluir({ tipo: 'equipe', id: e.id, nome: e.nome })} />
                    </Td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </Table>
      )}
      {form ? (
        <Modal title={form.id ? 'Editar equipe' : 'Nova equipe'} onClose={() => setForm(null)}
          footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" form="form-equipe">Salvar</Button></>}>
          <form id="form-equipe" onSubmit={salvar} className="flex flex-col gap-4">
            <Select label="Unidade" required value={form.unit_id ?? ''} onChange={(e) => setForm({ ...form, unit_id: e.target.value })}>
              {unidadesAtivas.concat(dados.unidades.filter((u) => u.situacao !== 'ativo' && u.id === form.unit_id)).map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </Select>
            <Input label="Nome da equipe" required value={form.nome ?? ''} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select label="Tipo" value={form.tipo ?? 'ESF'} onChange={(e) => setForm({ ...form, tipo: e.target.value as any })}>
                {TIPOS_EQUIPE.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
              <Input label="INE (10 dígitos, opcional)" maxLength={10} className="font-mono" value={form.ine ?? ''} onChange={(e) => setForm({ ...form, ine: e.target.value })} />
            </div>
            <Input label="Código local (opcional)" value={form.codigo_local ?? ''} onChange={(e) => setForm({ ...form, codigo_local: e.target.value })} />
            <FormErro msg={erro} />
          </form>
        </Modal>
      ) : null}
      {membros ? (
        <EquipeMembrosModal equipe={membros} unidades={dados.unidades} equipes={dados.equipes} contracts={contracts} competencias={competencias}
          competenciaInicialId={activeCompetenciaId} onClose={() => setMembros(null)} onChanged={(m) => { feedback(m); reload(); }} />
      ) : null}
    </>
  );
}
