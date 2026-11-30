import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { validarSemanas } from '../domain/redistribution';
import type { Competencia, PeriodoSemana } from '../types';
import { Button, IconButton } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

interface Props { competencia: Competencia; onClose: () => void; onSaved: () => void }

/** Edita as semanas de uma competência não encerrada. Semana com produção lançada não pode ser removida. */
export function EditarSemanasModal({ competencia, onClose, onSaved }: Props) {
  const [semanas, setSemanas] = useState<PeriodoSemana[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { api.getSemanas(competencia.id).then(setSemanas).catch((e) => setErro(e.message)); }, [competencia.id]);

  const invalido = semanas ? validarSemanas(competencia.ano, competencia.mes, semanas) : null;
  const ultimoDia = new Date(competencia.ano, competencia.mes, 0).getDate();
  const iso = (d: number) => `${competencia.ano}-${String(competencia.mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const salvar = async () => {
    if (!semanas) return;
    setOcupado(true); setErro(null);
    try { await api.salvarSemanas(competencia.id, semanas); onSaved(); onClose(); }
    catch (e: any) { setErro(e.message); } finally { setOcupado(false); }
  };

  return (
    <Modal title="Semanas da competência" subtitle={competencia.nome} size="lg" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancelar</Button><Button onClick={salvar} disabled={!semanas || !!invalido || ocupado}>{ocupado ? 'Salvando…' : 'Salvar semanas'}</Button></>}>
      {erro ? <p role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2 mb-3">{erro}</p> : null}
      {!semanas ? <p className="text-body text-ink-muted" role="status">Carregando…</p> : (
        <div className="flex flex-col gap-3">
          {semanas.map((s, i) => (
            <div key={s.numero ?? `n${i}`} className="grid grid-cols-[auto_1fr_1fr_auto] gap-2 items-end">
              <span className="text-body-strong pb-2">Semana {i + 1}</span>
              <Input label="Início" type="date" value={s.data_inicio} onChange={(e) => setSemanas((l) => l!.map((x, j) => (j === i ? { ...x, data_inicio: e.target.value } : x)))} />
              <Input label="Fim" type="date" value={s.data_fim} onChange={(e) => setSemanas((l) => l!.map((x, j) => (j === i ? { ...x, data_fim: e.target.value } : x)))} />
              <IconButton icon={Trash2} label={`Remover semana ${i + 1}`} onClick={() => setSemanas((l) => l!.filter((_, j) => j !== i))} />
            </div>
          ))}
          <div><Button variant="secondary" icon={Plus} onClick={() => setSemanas((l) => {
            const fim = l!.length ? Number(l![l!.length - 1].data_fim.slice(8)) : 0;
            return [...l!, { data_inicio: iso(Math.min(fim + 1, ultimoDia)), data_fim: iso(ultimoDia) }];
          })}>Adicionar semana</Button></div>
          {invalido ? <p role="alert" className="text-caption text-danger">{invalido}</p> : null}
          <p className="text-caption text-ink-muted">Semanas removidas não podem ter produção lançada; a produção das demais acompanha a renumeração.</p>
        </div>
      )}
    </Modal>
  );
}
