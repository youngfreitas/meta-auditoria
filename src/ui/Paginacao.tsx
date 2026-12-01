import { Button } from './Button';

/** Páginas visíveis: primeira, última e vizinhas da atual; `null` marca o salto. */
function paginasVisiveis(atual: number, total: number): (number | null)[] {
  const nums = [...new Set([0, atual - 1, atual, atual + 1, total - 1])].filter((n) => n >= 0 && n < total).sort((a, b) => a - b);
  return nums.flatMap((n, i) => (i && n - nums[i - 1] > 1 ? [n - nums[i - 1] === 2 ? n - 1 : null, n] : [n]));
}

/** Fatia a lista; a página é ajustada se a lista encolher. */
export function paginar<T>(lista: T[], pagina: number, porPagina: number) {
  const total = Math.max(1, Math.ceil(lista.length / porPagina));
  const atual = Math.min(pagina, total - 1);
  return { atual, total, itens: lista.slice(atual * porPagina, (atual + 1) * porPagina) };
}

export function Paginacao({ atual, total, onChange }: { atual: number; total: number; onChange: (pagina: number) => void }) {
  if (total <= 1) return null;
  return (
    <nav className="flex flex-wrap items-center justify-center gap-1" aria-label="Páginas">
      <Button size="sm" variant="ghost" disabled={atual === 0} onClick={() => onChange(atual - 1)}>Anterior</Button>
      {paginasVisiveis(atual, total).map((n, i) => (n === null
        ? <span key={`s${i}`} className="text-caption text-ink-muted px-1">…</span>
        : <Button key={n} size="sm" variant={n === atual ? 'primary' : 'secondary'} aria-current={n === atual ? 'page' : undefined} aria-label={`Página ${n + 1}`} onClick={() => onChange(n)}>{n + 1}</Button>))}
      <Button size="sm" variant="ghost" disabled={atual >= total - 1} onClick={() => onChange(atual + 1)}>Próxima</Button>
    </nav>
  );
}
