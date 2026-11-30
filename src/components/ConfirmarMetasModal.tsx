import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { Badge } from '../ui/Badge';
import { Table, Th, Td } from '../ui/Table';
import type { MetaPrevia } from '../types';

interface Props {
  titulo: string;
  metas: MetaPrevia[];
  /** Metas atuais que deixarão de valer (arquivadas; a produção lançada é preservada). */
  arquivadas?: { descricao: string }[];
  carregando?: boolean;
  salvando?: boolean;
  onConfirmar: () => void;
  onVoltar: () => void;
}

/** Lista as metas que o cargo carrega antes de incluir o profissional ou trocar o cargo. */
export function ConfirmarMetasModal({ titulo, metas, arquivadas = [], carregando, salvando, onConfirmar, onVoltar }: Props) {
  return (
    <Modal title="Confirmar metas do profissional" subtitle={titulo} size="lg" onClose={onVoltar}
      footer={<><Button variant="secondary" onClick={onVoltar} disabled={salvando}>Voltar</Button>
        <Button onClick={onConfirmar} disabled={salvando || carregando}>{salvando ? 'Salvando…' : 'Confirmar e salvar'}</Button></>}>
      {carregando ? <p className="text-body text-ink-muted" role="status">Carregando metas…</p> : (
        <div className="flex flex-col gap-4">
          {metas.length === 0
            ? <p className="text-body text-warning">Este cargo não tem metas ligadas para esta unidade e carga horária. O profissional será incluído sem metas.</p>
            : (
              <Table>
                <thead><tr><Th>Meta</Th><Th>Periodicidade</Th><Th numeric>Referência</Th><Th numeric>Meta mensal</Th></tr></thead>
                <tbody>
                  {metas.map((m) => (
                    <tr key={m.ref_id}>
                      <Td>{m.descricao}{m.origem === 'avulsa' ? <> <Badge tone="warning" icon={false}>fora do contrato</Badge></> : null}</Td>
                      <Td className="capitalize">{m.periodicidade}</Td>
                      <Td numeric>{m.quantidade_referencia ?? '—'}</Td>
                      <Td numeric>{m.meta_mensal}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          {arquivadas.length ? (
            <div>
              <p className="text-body-strong text-ink mb-1">Metas que deixam de valer (arquivadas, a produção já lançada é preservada):</p>
              <ul className="list-disc pl-5 text-body text-ink-muted">{arquivadas.map((a) => <li key={a.descricao}>{a.descricao}</li>)}</ul>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
