import { useEffect, useState } from 'react';
import { admin, baixarArquivo } from '../../services/api';
import { Badge, Button, Table, Td, Th } from '../../ui';

interface Tabela { nome: string; linhas: number; colunas: number }

/** Exportação do banco em CSV (somente perfil dev): uma tabela por arquivo. */
export function DadosView() {
  const [tabelas, setTabelas] = useState<Tabela[] | null>(null);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [baixando, setBaixando] = useState<string | null>(null);

  useEffect(() => { admin.getTabelasBanco().then(setTabelas).catch((e) => setErro(e.message)); }, []);

  const baixar = async (t: Tabela) => {
    setBaixando(t.nome); setErro(''); setAviso('');
    try { setAviso(`Arquivo gerado: ${await baixarArquivo(`/api/admin/dados/${encodeURIComponent(t.nome)}/csv`, `banco_${t.nome}.csv`)}`); }
    catch (e: any) { setErro(e.message); } finally { setBaixando(null); }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-ink-muted">
        Baixe uma cópia dos dados do banco em CSV (abre direto no Excel), caso precise conferir ou guardar. Senhas e dados de acesso nunca são incluídos,
        e cada download fica registrado no histórico de alterações.
      </p>
      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
      {aviso ? <p role="status" className="text-body text-success">{aviso}</p> : null}
      {!tabelas && !erro ? <p className="text-body text-ink-muted">Carregando tabelas…</p> : null}
      {tabelas ? (
        <Table>
          <thead><tr><Th>Tabela</Th><Th numeric>Registros</Th><Th numeric>Colunas</Th><Th numeric>Baixar</Th></tr></thead>
          <tbody>
            {tabelas.map((t) => (
              <tr key={t.nome}>
                <Td><span className="font-mono">{t.nome}</span> {t.linhas === 0 ? <Badge tone="neutral" icon={false}>vazia</Badge> : null}</Td>
                <Td numeric>{t.linhas.toLocaleString('pt-BR')}</Td>
                <Td numeric>{t.colunas}</Td>
                <Td numeric><Button size="sm" variant="secondary" icon="download" disabled={baixando !== null} onClick={() => baixar(t)}>{baixando === t.nome ? 'Gerando…' : 'CSV'}</Button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : null}
    </div>
  );
}
