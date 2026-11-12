import { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import type { Contract, Enquadramento, Professional } from '../../types';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select, Textarea } from '../../ui/Input';
import { Modal } from '../../ui/Modal';
import { Badge } from '../../ui/Badge';
import { FormErro } from './shared';

interface Props { profissional: Professional; contracts: Contract[]; onClose: () => void }

const fmt = (d?: string | null) => (d ? d.split('-').reverse().join('/') : '—');

export function EnquadramentosModal({ profissional, contracts, onClose }: Props) {
  const [lista, setLista] = useState<Enquadramento[]>([]);
  const [form, setForm] = useState<Partial<Enquadramento> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [apagar, setApagar] = useState<string | null>(null);

  const carregar = () => api.getEnquadramentos(profissional.id).then(setLista).catch((e) => setErro(e.message));
  useEffect(() => { carregar(); }, [profissional.id]);

  const contrato = contracts.find((c) => c.id === form?.contract_id);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    try {
      await api.salvarEnquadramento(profissional.id, form);
      setForm(null); setErro(null); carregar();
    } catch (err: any) { setErro(err.message); }
  };

  const remover = async (id: string) => {
    try { await api.excluirEnquadramento(id); setApagar(null); carregar(); }
    catch (err: any) { setErro(err.message); }
  };

  const novo = () => { setErro(null); setForm({ contract_id: contracts[0]?.id }); };
  const trocarContrato = (id: string) => setForm({ ...form, contract_id: id, termo_referencia_id: null, aditivo_id: null, apostilamento_id: null });

  return (
    <Modal title="Enquadramento contratual" subtitle={profissional.nome_completo} size="lg" onClose={onClose}
      footer={form
        ? <><Button key="voltar" variant="secondary" onClick={() => { setForm(null); setErro(null); }}>Voltar</Button><Button key="salvar" type="submit" form="form-enq">Salvar enquadramento</Button></>
        : <><Button key="fechar" variant="secondary" onClick={onClose}>Fechar</Button><Button key="novo" icon="plus" onClick={novo} disabled={!contracts.length}>Novo enquadramento</Button></>}>
      {form ? (
        <form id="form-enq" onSubmit={salvar} className="flex flex-col gap-4">
          <Select label="Contrato ou convênio" required value={form.contract_id ?? ''} onChange={(e) => trocarContrato(e.target.value)}>
            {contracts.map((c) => <option key={c.id} value={c.id}>{c.titulo}</option>)}
          </Select>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Termo de Referência (opcional)" value={form.termo_referencia_id ?? ''} onChange={(e) => setForm({ ...form, termo_referencia_id: e.target.value || null })}>
              <option value="">Nenhum</option>
              {contrato?.termo_referencia ? <option value={contrato.termo_referencia.id}>Previsto no {contrato.termo_referencia.numero_tr}</option> : null}
            </Select>
            <Input label="Item do Plano de Trabalho (opcional)" value={form.plano_trabalho_ref ?? ''} onChange={(e) => setForm({ ...form, plano_trabalho_ref: e.target.value })} />
            <Select label="Aditivo (opcional)" value={form.aditivo_id ?? ''} onChange={(e) => setForm({ ...form, aditivo_id: e.target.value || null })}>
              <option value="">Nenhum</option>
              {(contrato?.aditivos ?? []).map((a) => <option key={a.id} value={a.id}>Aditivo {a.numero} · {a.tipo}</option>)}
            </Select>
            <Select label="Apostilamento (opcional)" value={form.apostilamento_id ?? ''} onChange={(e) => setForm({ ...form, apostilamento_id: e.target.value || null })}>
              <option value="">Nenhum</option>
              {(contrato?.apostilamentos ?? []).map((a) => <option key={a.id} value={a.id}>Apostilamento {a.numero} · {a.tipo}</option>)}
            </Select>
            <Input type="date" label="Início do período" value={form.data_inicio ?? ''} onChange={(e) => setForm({ ...form, data_inicio: e.target.value })} />
            <Input type="date" label="Fim do período" min={form.data_inicio ?? undefined} value={form.data_fim ?? ''} onChange={(e) => setForm({ ...form, data_fim: e.target.value })} />
          </div>
          <Textarea label="Observação (opcional)" rows={2} value={form.observacao ?? ''} onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
          <FormErro msg={erro} />
        </form>
      ) : (
        <>
          {lista.length === 0 ? <p className="text-body text-ink-muted">Nenhum enquadramento cadastrado. Um profissional pode estar enquadrado em vários contratos ou períodos.</p> : (
            <ul className="flex flex-col gap-3">
              {lista.map((e) => (
                <li key={e.id} className="border border-line rounded-lg p-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex flex-col gap-1">
                    <strong className="text-ink">{e.contrato_titulo}</strong>
                    <span className="text-caption text-ink-muted">{fmt(e.data_inicio)} a {e.data_fim ? fmt(e.data_fim) : 'em aberto'}</span>
                    <div className="flex flex-wrap gap-1.5">
                      {e.tr_numero ? <Badge tone="neutral" icon={false}>Previsto no {e.tr_numero}</Badge> : null}
                      {e.aditivo_numero ? <Badge tone="brand" icon={false}>Aditivo {e.aditivo_numero}</Badge> : null}
                      {e.apostilamento_numero ? <Badge tone="brand" icon={false}>Apostilamento {e.apostilamento_numero}</Badge> : null}
                      {e.plano_trabalho_ref ? <Badge tone="neutral" icon={false}>Plano: {e.plano_trabalho_ref}</Badge> : null}
                    </div>
                    {e.observacao ? <span className="text-caption text-ink-muted">{e.observacao}</span> : null}
                  </div>
                  <div className="shrink-0">
                    {apagar === e.id ? (
                      <><Button size="sm" variant="secondary" onClick={() => setApagar(null)}>Não</Button> <Button size="sm" onClick={() => remover(e.id)}>Remover</Button></>
                    ) : (
                      <>
                        <IconButton icon={Pencil} label="Editar enquadramento" size="sm" onClick={() => { setErro(null); setForm(e); }} />
                        <IconButton icon={Trash2} label="Remover enquadramento" size="sm" onClick={() => setApagar(e.id)} />
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <FormErro msg={erro} />
        </>
      )}
    </Modal>
  );
}
