import { useEffect, useState } from 'react';
import { Modal } from '../../ui/Modal';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Input';
import { Badge } from '../../ui/Badge';
import { api } from '../../services/api';
import type { ImpactoExclusao } from '../../types';
import type { AlvoExclusao } from './shared';
import { FormErro } from './shared';

const ROTULO: Record<string, string> = { unidade: 'a unidade', equipe: 'a equipe', cargo: 'o cargo', profissional: 'o profissional' };

function linhas(tipo: string, i: ImpactoExclusao): { n: number; texto: string }[] {
  const todas = [
    { n: i.vinculos, texto: 'vínculo(s) mensais' },
    { n: i.itens_plano, texto: 'item(ns) do plano de metas do cargo' },
    { n: i.metas, texto: 'meta(s) mensais geradas' },
    { n: i.producoes, texto: 'lançamento(s) de produção semanal' },
    { n: i.populacoes, texto: 'registro(s) de população vinculada (ACS)' },
    { n: i.enquadramentos, texto: 'enquadramento(s) contratual(is)' },
  ];
  return todas.filter((l) => l.n > 0);
}

interface Props { alvo: AlvoExclusao; onClose: () => void; onDone: (msg: string) => void }

/** Mostra tudo o que será removido e exige digitar o nome do registro. */
export function ExclusaoCascataDialog({ alvo, onClose, onDone }: Props) {
  const [impacto, setImpacto] = useState<ImpactoExclusao | null>(null);
  const [confirmacao, setConfirmacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getImpactoExclusao(alvo.tipo, alvo.id).then(setImpacto).catch((e) => setErro(e.message));
  }, [alvo.tipo, alvo.id]);

  const confere = confirmacao.trim() === alvo.nome.trim();
  const itens = impacto ? linhas(alvo.tipo, impacto) : [];

  const confirmar = async () => {
    setBusy(true); setErro(null);
    try {
      await api.excluirCadastro(alvo.tipo, alvo.id, confirmacao);
      onDone(`${alvo.nome} excluído(a) com sucesso.`);
    } catch (e: any) {
      setErro(e.message);
    } finally { setBusy(false); }
  };

  return (
    <Modal title={`Excluir ${ROTULO[alvo.tipo]}`} subtitle={alvo.nome} onClose={onClose} size="md"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Cancelar</Button>
        <Button onClick={confirmar} disabled={busy || !impacto || impacto.bloqueado || !confere}>Excluir definitivamente</Button>
      </>}>
      {!impacto && !erro ? <p className="text-body text-ink-muted">Calculando o que será removido…</p> : null}
      {impacto?.bloqueado ? (
        <div className="flex flex-col gap-2" role="alert">
          <Badge tone="danger">Exclusão bloqueada</Badge>
          <p className="text-body text-ink">{impacto.motivo}</p>
        </div>
      ) : null}
      {impacto && !impacto.bloqueado ? (
        <>
          <div>
            {alvo.tipo === 'equipe' ? (
              <p className="text-body text-ink">
                {impacto.vinculos > 0
                  ? <><strong>{impacto.vinculos}</strong> vínculo(s) mensais deixam de ter equipe e voltam para "Geral da unidade". Os vínculos, as metas e a produção são mantidos.</>
                  : 'Nenhum profissional está nesta equipe.'}
              </p>
            ) : (<>
            <p className="text-body-strong text-ink mb-2">Esta ação é permanente e remove também:</p>
            {itens.length ? (
              <ul className="list-disc pl-5 text-body text-ink space-y-1">
                {itens.map((l) => <li key={l.texto}><strong>{l.n}</strong> {l.texto}</li>)}
              </ul>
            ) : <p className="text-body text-ink-muted">Nenhum dado dependente.</p>}
            </>)}
          </div>
          <Input label={<>Digite <strong>{alvo.nome}</strong> para confirmar</>} value={confirmacao} autoComplete="off"
            onChange={(e) => setConfirmacao(e.target.value)} />
        </>
      ) : null}
      <FormErro msg={erro} />
    </Modal>
  );
}
