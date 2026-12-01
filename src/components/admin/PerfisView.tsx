import { DESCRICAO_PERFIL, PERFIS, pode, ROTULO_PERFIL, ROTULO_PERMISSAO, type Permissao } from '../../domain/permissoes';

/** Consulta da matriz de permissões aplicada pelo servidor. */
export function PerfisView() {
  return (
    <div className="flex flex-col gap-4">
      <dl className="ma-adm-colunas">
        {PERFIS.map((p) => <div key={p}><dt className="text-body-strong">{ROTULO_PERFIL[p]}</dt><dd className="text-caption text-ink-muted">{DESCRICAO_PERFIL[p]}</dd></div>)}
      </dl>
      <div className="overflow-x-auto">
        <table className="ma-adm-matriz">
          <thead><tr><th scope="col">Permissão</th>{PERFIS.map((p) => <th key={p} scope="col">{ROTULO_PERFIL[p]}</th>)}</tr></thead>
          <tbody>
            {(Object.keys(ROTULO_PERMISSAO) as Permissao[]).map((perm) => (
              <tr key={perm}>
                <th scope="row">{ROTULO_PERMISSAO[perm]}</th>
                {PERFIS.map((p) => <td key={p} className={pode(p, perm) ? 'is-sim' : undefined}>{pode(p, perm) ? 'Sim' : 'Não'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
