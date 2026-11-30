import { useCallback, useEffect, useState } from 'react';
import { rotuloPerfil } from '../domain/permissoes';
import { admin, baixarArquivo } from '../services/api';
import type { AuditFiltro, AuditoriaPagina } from '../types';
import { Button, Input, Select, Table, Td, Th } from '../ui';
import { fmtDataHora } from '../lib/format';
import { nomeAcao, nomeEntidade, resumirValor } from '../lib/auditoria';

function Mudanca({ antes, depois }: { antes?: string | null; depois?: string | null }) {
  const a = resumirValor(antes), d = resumirValor(depois);
  if (!a.length && !d.length) return <span className="text-ink-muted">—</span>;
  const lista = (itens: { campo: string; valor: string }[]) => itens.map((i) => (i.campo ? `${i.campo}: ${i.valor}` : i.valor));
  return (
    <div className="text-caption flex flex-col gap-1 max-w-[320px]">
      {a.length ? <div><span className="text-ink-muted">Antes: </span>{lista(a).join(' · ')}</div> : null}
      {d.length ? <div><span className="text-ink-muted">{a.length ? 'Depois: ' : 'Registrado: '}</span>{lista(d).join(' · ')}</div> : null}
    </div>
  );
}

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
      const q = new URLSearchParams(Object.entries(aplicado).filter(([, v]) => v) as [string, string][]).toString();
      await baixarArquivo(`/api/admin/auditoria/export${q ? `?${q}` : ''}`, 'Historico_de_alteracoes.xlsx');
    } catch (e: any) { setErro(e.message); }
  };

  const total = dados?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body text-ink-muted">Quem fez o quê e quando: cada alteração feita no sistema fica registrada aqui, com o que mudou e o motivo informado.</p>

      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => { e.preventDefault(); buscar(); }}>
        <Input label="Busca" icon="search" placeholder="Nome, ação ou motivo…" value={filtro.q ?? ''} onChange={set('q')} />
        <Input label="Quem fez" placeholder="Nome do usuário" value={filtro.usuario ?? ''} onChange={set('usuario')} />
        <Select label="O que foi feito" value={filtro.acao ?? ''} onChange={set('acao')}>
          <option value="">Todas</option>
          {dados?.acoes.map((a) => <option key={a} value={a}>{nomeAcao(a)}</option>)}
        </Select>
        <Select label="Sobre" value={filtro.entidade ?? ''} onChange={set('entidade')}>
          <option value="">Todas</option>
          {dados?.entidades.map((a) => <option key={a} value={a}>{nomeEntidade(a)}</option>)}
        </Select>
        <Input label="A partir de" type="date" value={filtro.de ?? ''} onChange={set('de')} />
        <Input label="Até o dia" type="date" value={filtro.ate ?? ''} onChange={set('ate')} />
        <div className="flex items-end gap-2 lg:col-span-2">
          <Button type="submit" icon="funnel">Filtrar</Button>
          <Button variant="secondary" onClick={limpar}>Limpar</Button>
          <Button variant="secondary" icon="download" onClick={exportar}>Baixar histórico (Excel)</Button>
        </div>
      </form>

      {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}

      {carregando && !dados ? <p className="text-body text-ink-muted">Carregando registros…</p> : dados && dados.itens.length === 0 ? (
        <p className="text-body text-ink-muted">Nenhum registro encontrado.</p>
      ) : dados ? (
        <>
          <Table>
            <thead>
              <tr><Th>Quando</Th><Th>Quem</Th><Th>O que foi feito</Th><Th>O que mudou</Th><Th>Motivo</Th></tr>
            </thead>
            <tbody>
              {dados.itens.map((l) => (
                <tr key={l.id}>
                  <Td className="text-caption whitespace-nowrap">{fmtDataHora(l.created_at)}</Td>
                  <Td><div className="text-body-strong text-ink">{l.user_nome}</div>{l.user_perfil ? <div className="text-caption text-ink-muted">{rotuloPerfil(l.user_perfil)}</div> : null}</Td>
                  <Td>
                    <div className="text-body-strong text-ink">{nomeAcao(l.acao)}</div>
                    <div className="text-caption text-ink-muted">{nomeEntidade(l.entidade)}</div>
                    <details className="text-caption text-ink-muted mt-1">
                      <summary className="cursor-pointer">Detalhes técnicos</summary>
                      <div className="font-mono break-all">{l.acao} · {l.entidade_id}{l.ip ? ` · IP ${l.ip}` : ''}</div>
                    </details>
                  </Td>
                  <Td><Mudanca antes={l.valor_anterior} depois={l.valor_novo} /></Td>
                  <Td className="text-caption">{l.justificativa || '—'}</Td>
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
