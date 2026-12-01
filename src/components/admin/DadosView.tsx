import { useCallback, useEffect, useState } from 'react';
import { admin, baixarArquivo, type ResumoAdmin } from '../../services/api';
import { Button, Modal } from '../../ui';
import { fmtDataHora, fmtTamanho } from '../../lib/format';

interface Tabela { nome: string; linhas: number; colunas: number }

/** Exportação do banco em CSV, cópias de segurança e verificação (somente Operador). */
export function DadosView() {
  const [tabelas, setTabelas] = useState<Tabela[] | null>(null);
  const [copias, setCopias] = useState<ResumoAdmin['banco']['copias']>([]);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [selecionando, setSelecionando] = useState(false);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());

  const carregar = useCallback(async () => {
    try {
      const [t, r] = await Promise.all([admin.getTabelasBanco(), admin.getResumo()]);
      setTabelas(t); setCopias(r.banco.copias);
    } catch (e: any) { setErro(e.message); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const executar = async (acao: () => Promise<string>) => {
    setOcupado(true); setErro(''); setAviso('');
    try { setAviso(await acao()); } catch (e: any) { setErro(e.message); } finally { setOcupado(false); }
  };
  const exportar = (nomes?: string[]) => executar(async () => {
    const q = nomes ? `?tabelas=${encodeURIComponent(nomes.join(','))}` : '';
    const nome = await baixarArquivo(`/api/admin/dados/exportar${q}`, nomes?.length === 1 ? `banco_${nomes[0]}.csv` : 'banco.zip');
    setSelecionando(false);
    return `Arquivo gerado: ${nome}`;
  });
  const alternar = (nome: string) => setMarcadas((m) => { const n = new Set(m); if (!n.delete(nome)) n.add(nome); return n; });
  const totalLinhas = tabelas?.reduce((s, t) => s + t.linhas, 0) ?? 0;

  return (
    <div className="flex flex-col gap-6">
      {erro && !selecionando ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
      {aviso ? <p role="status" className="text-body text-success">{aviso}</p> : null}

      <section className="flex flex-col gap-3">
        <h3 className="text-title">Exportar em CSV</h3>
        <p className="text-body text-ink-muted">
          {tabelas ? `${tabelas.length} tabelas · ${totalLinhas.toLocaleString('pt-BR')} registros. ` : ''}
          Várias tabelas saem em um arquivo .zip, com um CSV por tabela (abre no Excel). Senhas e sessões nunca são incluídas, e cada download fica no histórico.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button icon="download" disabled={!tabelas || ocupado} onClick={() => exportar()}>Exportar banco completo</Button>
          <Button variant="secondary" disabled={!tabelas || ocupado} onClick={() => { setErro(''); setSelecionando(true); }}>Exportar itens específicos</Button>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-title">Cópias de segurança e verificação</h3>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={ocupado} onClick={() => executar(async () => { const r = await admin.criarCopia(); await carregar(); return `Cópia criada: ${r.nome}`; })}>Gerar cópia de segurança</Button>
          <Button variant="secondary" disabled={ocupado} onClick={() => executar(async () => {
            const r = await admin.verificarIntegridade();
            if (r.problemas.length) throw new Error(`O banco apresentou ${r.problemas.length} problema(s): ${r.problemas[0]}`);
            return r.orfaos ? `Estrutura íntegra. ${r.orfaos} registro(s) antigo(s) apontam para itens que não existem mais.` : 'Banco íntegro: nenhum problema encontrado.';
          })}>Verificar integridade</Button>
        </div>
        <p className="text-caption text-ink-muted">As cópias ficam guardadas na pasta de dados do servidor.</p>
        {copias.length ? (
          <ul className="ma-adm-lista">
            {copias.slice(0, 6).map((c) => <li key={c.nome} className="ma-adm-linha"><div className="ma-adm-linha__texto"><span className="font-mono text-caption">{c.nome}</span></div><small className="whitespace-nowrap">{fmtDataHora(c.criada_em)} · {fmtTamanho(c.bytes)}</small></li>)}
          </ul>
        ) : null}
      </section>

      {selecionando && tabelas ? (
        <Modal title="Exportar itens específicos" size="md" onClose={() => setSelecionando(false)}
          footer={<><Button variant="secondary" onClick={() => setSelecionando(false)}>Cancelar</Button>
            <Button icon="download" disabled={!marcadas.size || ocupado} onClick={() => exportar([...marcadas])}>{ocupado ? 'Gerando…' : `Exportar ${marcadas.size || ''} em CSV`}</Button></>}>
          {erro ? <p role="alert" className="text-body text-danger">{erro}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={() => setMarcadas(new Set(tabelas.map((t) => t.nome)))}>Marcar todas</Button>
            <Button size="sm" variant="ghost" onClick={() => setMarcadas(new Set())}>Limpar</Button>
          </div>
          <ul className="ma-adm-escolhas">
            {tabelas.map((t) => (
              <li key={t.nome}>
                <label>
                  <input type="checkbox" checked={marcadas.has(t.nome)} onChange={() => alternar(t.nome)} />
                  <span><strong>{t.nome}</strong><small>{t.linhas.toLocaleString('pt-BR')} registros</small></span>
                </label>
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}
    </div>
  );
}
