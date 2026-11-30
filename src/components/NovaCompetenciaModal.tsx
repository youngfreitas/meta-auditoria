import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { validarSemanas } from '../domain/redistribution';
import type { Contract, PeriodoSemana, PreviaNovaCompetencia } from '../types';
import { Button, IconButton } from '../ui/Button';
import { Input, Select } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { Table, Th, Td } from '../ui/Table';

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const fmt = (d: string) => d.split('-').reverse().join('/');

interface Props { contrato: Contract; onClose: () => void; onCreated: (id: string, msg: string) => void }

/** Nova competência em 4 passos: mês → profissionais importados → semanas → confirmação. */
export function NovaCompetenciaModal({ contrato, onClose, onCreated }: Props) {
  const hoje = new Date();
  const [passo, setPasso] = useState(1);
  const [ano, setAno] = useState(hoje.getFullYear());
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [previa, setPrevia] = useState<PreviaNovaCompetencia | null>(null);
  const [semanas, setSemanas] = useState<PeriodoSemana[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => { setPrevia(null); }, [ano, mes]);

  const buscarPrevia = async () => {
    setErro(null); setOcupado(true);
    try {
      const p = await api.getPreviaNovaCompetencia(contrato.id, ano, mes);
      setPrevia(p); setSemanas(p.semanas); setPasso(2);
    } catch (e: any) { setErro(e.message); } finally { setOcupado(false); }
  };

  const erroSemanas = passo >= 3 ? validarSemanas(ano, mes, semanas as { data_inicio: string; data_fim: string }[]) : null;
  const ultimoDia = new Date(ano, mes, 0).getDate();
  const iso = (d: number) => `${ano}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  const adicionar = () => {
    const fimAnterior = semanas.length ? Number(semanas[semanas.length - 1].data_fim.slice(8)) : 0;
    const ini = Math.min(fimAnterior + 1, ultimoDia);
    setSemanas((s) => [...s, { data_inicio: iso(ini), data_fim: iso(ultimoDia) }]);
  };

  const criar = async () => {
    setErro(null); setOcupado(true);
    try {
      const r = await api.criarCompetenciaNova({ contrato_id: contrato.id, ano, mes, semanas: semanas.map(({ data_inicio, data_fim }) => ({ data_inicio, data_fim })) });
      onCreated(r.id, `Competência ${r.nome} criada com ${r.vinculos_importados} profissional(is) importado(s) e a produção zerada.`);
      onClose();
    } catch (e: any) { setErro(e.message); } finally { setOcupado(false); }
  };

  const rodape = (
    <>
      <Button variant="secondary" onClick={passo === 1 ? onClose : () => setPasso(passo - 1)} disabled={ocupado}>{passo === 1 ? 'Cancelar' : 'Voltar'}</Button>
      {passo === 1 ? <Button onClick={buscarPrevia} disabled={ocupado}>{ocupado ? 'Carregando…' : 'Continuar'}</Button> : null}
      {passo === 2 ? <Button onClick={() => setPasso(3)}>Continuar</Button> : null}
      {passo === 3 ? <Button onClick={() => setPasso(4)} disabled={!!erroSemanas}>Continuar</Button> : null}
      {passo === 4 ? <Button onClick={criar} disabled={ocupado}>{ocupado ? 'Criando…' : 'Confirmar e criar competência'}</Button> : null}
    </>
  );

  return (
    <Modal title="Nova competência" subtitle={`${contrato.titulo} · passo ${passo} de 4`} size="lg" onClose={onClose} footer={rodape}>
      {erro ? <p role="alert" className="text-caption text-danger bg-danger-soft rounded-md px-3 py-2 mb-3">{erro}</p> : null}

      {passo === 1 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select label="Mês" value={mes} onChange={(e) => setMes(parseInt(e.target.value, 10))}>
            {MESES.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}
          </Select>
          <Input label="Ano" type="number" min={2000} max={2100} value={ano} onChange={(e) => setAno(parseInt(e.target.value, 10) || ano)} />
          <p className="sm:col-span-2 text-caption text-ink-muted">A competência é do contrato inteiro: vale para todos os lotes.</p>
        </div>
      ) : null}

      {passo === 2 && previa ? (
        <div className="flex flex-col gap-3">
          <p className="text-body">
            {previa.origem ? <>Os profissionais serão importados de <strong>{previa.origem.nome}</strong> (última competência do contrato). </> : 'Este contrato ainda não tem competência anterior: a nova começa sem profissionais. '}
            Plano de trabalho aplicado: <strong>{previa.versao_plano}</strong>.
            {previa.regera_metas ? ' A versão do plano mudou: as metas serão geradas de novo para o novo plano.' : ''}
          </p>
          {previa.profissionais.length ? (
            <div className="max-h-[320px] overflow-auto border border-line rounded-md">
              <Table>
                <thead><tr><Th>Profissional</Th><Th>Unidade</Th><Th>Cargo</Th><Th numeric>CH</Th><Th numeric>Metas ativas</Th></tr></thead>
                <tbody>{previa.profissionais.map((p, i) => (
                  <tr key={i}><Td>{p.profissional}</Td><Td>{p.unidade}</Td><Td>{p.cargo}</Td><Td numeric>{p.carga_horaria}h</Td><Td numeric>{p.metas_ativas}</Td></tr>
                ))}</tbody>
              </Table>
            </div>
          ) : null}
          <Badge tone="neutral" icon={false}>{previa.profissionais.length} profissional(is) · produção zerada</Badge>
        </div>
      ) : null}

      {passo === 3 ? (
        <div className="flex flex-col gap-3">
          <p className="text-body text-ink-muted">Pré-preenchido com 1–7, 8–14, 15–21 e 22–fim do mês. Crie, remova ou edite as semanas.</p>
          {semanas.map((s, i) => (
            <div key={i} className="grid grid-cols-[auto_1fr_1fr_auto] gap-2 items-end">
              <span className="text-body-strong pb-2">Semana {i + 1}</span>
              <Input label="Início" type="date" value={s.data_inicio} onChange={(e) => setSemanas((l) => l.map((x, j) => (j === i ? { ...x, data_inicio: e.target.value } : x)))} />
              <Input label="Fim" type="date" value={s.data_fim} onChange={(e) => setSemanas((l) => l.map((x, j) => (j === i ? { ...x, data_fim: e.target.value } : x)))} />
              <IconButton icon={Trash2} label={`Remover semana ${i + 1}`} onClick={() => setSemanas((l) => l.filter((_, j) => j !== i))} />
            </div>
          ))}
          <div><Button variant="secondary" icon={Plus} onClick={adicionar}>Adicionar semana</Button></div>
          {erroSemanas ? <p role="alert" className="text-caption text-danger">{erroSemanas}</p> : null}
          <p className="text-caption text-ink-muted">A meta mensal dos itens semanais continua sendo a referência × 4; a redistribuição usa o número de semanas.</p>
        </div>
      ) : null}

      {passo === 4 && previa ? (
        <div className="flex flex-col gap-2 text-body">
          <p><strong>{MESES[mes - 1]}/{ano}</strong> · {contrato.titulo}</p>
          <p>{previa.profissionais.length} profissional(is) importado(s) com as metas ativas · produção zerada.</p>
          <p>{semanas.length} semana(s): {semanas.map((s, i) => `S${i + 1} ${fmt(s.data_inicio)}–${fmt(s.data_fim)}`).join(' · ')}</p>
          <p className="text-caption text-ink-muted">A competência nasce “em preparação”; abra-a quando estiver pronta.</p>
        </div>
      ) : null}
    </Modal>
  );
}
