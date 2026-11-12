import { useCallback, useEffect, useState } from 'react';
import { admin } from '../services/api';
import type { AuditFiltro, AuditoriaPagina } from '../types';
import { Button, Input, Select, Table, Td, Th } from '../ui';
import { fmtDataHora } from '../lib/format';

const PAGE_SIZE = 50;

export function AuditoriaView() {
  const [filtro, setFiltro] = useState<AuditFiltro>({});
  const [aplicado, setAplicado] = useState<AuditFiltro>({});
  const [page, setPage] = useState(1);
  const [dados, setDados] = useState<AuditoriaPagina | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');

  const carregar = useCallback(async () => {
    try {
      setCarregando(true);
      setErro('');
      setDados(await admin.getAuditoria({ ...aplicado, page, pageSize: PAGE_SIZE }));
    } catch (e: any) { setErro(e.message); } finally { setCarregando(false); }
  }, [aplicado, page]);
  useEffect(() => { carregar(); }, [carregar]);

  const set = (k: keyof AuditFiltro) => (e: { target: { value: string } }) => setFiltro((f) => ({ ...f, [k]: e.target.value || undefined }));
  const buscar = () => { setPage(1); setAplicado({ ...filtro }); };
  const limpar = () => { setFiltro({}); setPage(1); setAplicado({}); };

  const exportar = async () => {
    try {
      const blob = await admin.exportarAuditoria(aplicado);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'Auditoria_Meta_Auditoria.xlsx'; a.click();
      URL.revokeObjectURL(url);
    } catch (e: any) { setErro(e.message); }
  };

  const total = dados?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-ink-muted">Registro de autores, datas, valores anteriores e novos e justificativas. O autor vem sempre da sessão.</p>

      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <Input label="Busca" icon="search" placeholder="Autor, ação, justificativa…" value={filtro.q ?? ''} onChange={set('q')} />
        <Input label="Usuário" placeholder="Nome ou ID" value={filtro.usuario ?? ''} onChange={set('usuario')} />
        <Select label="Ação" value={filtro.acao ?? ''} onChange={set('acao')}>
          <option value="">Todas</option>
          {dados?.acoes.map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
        <Select label="Entidade" value={filtro.entidade ?? ''} onChange={set('entidade')}>
          <option value="">Todas</option>
          {dados?.entidades.map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
        <Input label="De" type="date" value={filtro.de ?? ''} onChange={set('de')} />
        <Input label="Até" type="date" value={filtro.ate ?? ''} onChange={set('ate')} />
        <div className="flex items-end gap-2 lg:col-span-2">
          <Button type="submit" icon="funnel">Filtrar</Button>
          <Button variant="secondary" onClick={limpar}>Limpar</Button>
          <Button variant="secondary" icon="download" onClick={exportar}>Exportar XLSX</Button>
        </div>
      </form>

      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}

      {carregando && !dados ? <p className="text-body text-ink-muted">Carregando registros…</p> : dados && dados.itens.length === 0 ? (
        <p className="text-body text-ink-muted">Nenhum registro encontrado.</p>
      ) : dados ? (
        <>
          <Table>
            <thead>
              <tr><Th>Data e hora</Th><Th>Usuário</Th><Th>Ação</Th><Th>Entidade</Th><Th>Anterior</Th><Th>Novo</Th><Th>Justificativa</Th><Th>IP</Th></tr>
            </thead>
            <tbody>
              {dados.itens.map((l) => (
                <tr key={l.id}>
                  <Td className="text-caption whitespace-nowrap">{fmtDataHora(l.created_at)}</Td>
                  <Td><div className="text-body-strong text-ink">{l.user_nome}</div>{l.user_perfil ? <div className="text-caption text-ink-muted">{l.user_perfil === 'dev' ? 'Dev' : 'Padrão'}</div> : null}</Td>
                  <Td className="font-mono text-caption text-accent-ink">{l.acao}</Td>
                  <Td><div className="text-body-strong">{l.entidade}</div><div className="text-caption text-ink-muted font-mono break-all">{l.entidade_id}</div></Td>
                  <Td className="font-mono text-caption max-w-[220px] break-words">{l.valor_anterior || '—'}</Td>
                  <Td className="font-mono text-caption max-w-[220px] break-words">{l.valor_novo || '—'}</Td>
                  <Td className="text-caption">{l.justificativa || '—'}</Td>
                  <Td className="font-mono text-caption">{l.ip || '—'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-caption text-ink-muted">{total.toLocaleString('pt-BR')} registro(s) · página {page} de {paginas}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" iconRight={undefined} icon="chevron-left" disabled={page <= 1 || carregando} onClick={() => setPage((p) => p - 1)}>Anterior</Button>
              <Button size="sm" variant="secondary" iconRight="chevron-right" disabled={page >= paginas || carregando} onClick={() => setPage((p) => p + 1)}>Próxima</Button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
