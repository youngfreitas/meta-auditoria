/** Posições do gráfico de barras, em pixels reais. Função pura: sem DOM, testável em qualquer largura. */
export interface PontoBarra { label: string; tick?: string; value: number | null }
export interface Barra { index: number; x: number; y: number; w: number; h: number; hitX: number; hitW: number; centro: number; vazia: boolean }
export interface RotuloX { index: number; text: string; x: number; largura: number }
export interface LayoutBarras {
  plot: { x: number; y: number; w: number; h: number };
  max: number;
  grade: Array<{ valor: number; y: number }>;
  barras: Barra[];
  rotulos: RotuloX[];
  metaY: number | null;
}

/** Largura estimada de um texto de 11px (folgada, para nunca sobrepor). */
export const larguraTexto = (t: string) => Math.ceil(t.length * 6.6);

function teto(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

export function layoutBarras({ data, width, height, meta, selecionado = -1 }: {
  data: PontoBarra[]; width: number; height: number; meta?: number; selecionado?: number;
}): LayoutBarras {
  const maior = Math.max(0, meta ?? 0, ...data.map((d) => d.value ?? 0));
  const max = teto(maior);
  const esquerda = larguraTexto(`${max}%`) + 6;
  const topo = 44; // espaço do balão de valor
  const base = 24; // rótulos do eixo
  const plot = { x: esquerda, y: topo, w: Math.max(1, width - esquerda), h: Math.max(1, height - topo - base) };
  const yOf = (v: number) => plot.y + plot.h - (Math.max(0, Math.min(max, v)) / max) * plot.h;
  const faixa = plot.w / Math.max(1, data.length);
  const largura = Math.max(2, Math.min(28, faixa * 0.62));
  const barras = data.map((d, index) => {
    const hitX = plot.x + faixa * index;
    const centro = hitX + faixa / 2;
    const vazia = d.value === null;
    const y = vazia ? plot.y + plot.h : yOf(d.value as number);
    return { index, x: centro - largura / 2, y, w: largura, h: plot.y + plot.h - y, hitX, hitW: faixa, centro, vazia };
  });
  // Rótulos: o selecionado tem prioridade, depois do último para o primeiro; só entra quem não colide.
  const ordem = data.map((_, i) => data.length - 1 - i);
  if (selecionado >= 0 && selecionado < data.length) ordem.unshift(selecionado);
  const rotulos: RotuloX[] = [];
  for (const index of ordem) {
    if (rotulos.some((r) => r.index === index)) continue;
    const text = data[index].tick ?? data[index].label;
    const w = larguraTexto(text);
    if (w > width) continue;
    const x = Math.max(w / 2, Math.min(width - w / 2, barras[index].centro));
    if (rotulos.every((r) => Math.abs(r.x - x) >= (r.largura + w) / 2 + 8)) rotulos.push({ index, text, x, largura: w });
  }
  rotulos.sort((a, b) => a.index - b.index);
  return {
    plot, max, barras, rotulos,
    grade: [0, 0.5, 1].map((t) => ({ valor: t * max, y: yOf(t * max) })),
    metaY: meta === undefined ? null : yOf(meta),
  };
}
