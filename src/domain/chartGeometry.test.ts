import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutBarras } from './chartGeometry';

const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dados = Array.from({ length: 24 }, (_, i) => ({
  label: `${meses[i % 12]}/${25 + Math.floor(i / 12)}`,
  value: i === 5 ? null : i === 6 ? 0 : (i * 13) % 101,
}));

for (const width of [260, 320, 390, 768, 1040]) {
  test(`gráfico de barras em ${width}px: rótulos dentro e sem sobreposição`, () => {
    for (const selecionado of [0, 7, 23]) {
      const l = layoutBarras({ data: dados, width, height: 240, meta: 100, selecionado });
      assert.ok(l.rotulos.some((r) => r.index === selecionado), 'rótulo selecionado visível');
      for (const [i, r] of l.rotulos.entries()) {
        assert.ok(r.x - r.largura / 2 >= 0 && r.x + r.largura / 2 <= width, `${r.text} cortado`);
        const ant = l.rotulos[i - 1];
        if (ant) assert.ok(ant.x + ant.largura / 2 < r.x - r.largura / 2, `${ant.text} sobre ${r.text}`);
      }
      for (const b of l.barras) assert.ok(b.x >= l.plot.x - 0.01 && b.x + b.w <= width + 0.01, 'barra fora da área');
    }
  });
}

test('barras partem do zero; sem lançamento fica vazia, zero lançado não', () => {
  const l = layoutBarras({ data: dados, width: 768, height: 240, meta: 100 });
  const base = l.plot.y + l.plot.h;
  for (const b of l.barras) assert.ok(Math.abs(b.y + b.h - base) < 0.001);
  assert.equal(l.barras[5].vazia, true);
  assert.equal(l.barras[6].vazia, false);
  assert.equal(l.barras[6].h, 0);
  assert.equal(l.max, 100);
  assert.equal(l.metaY, l.plot.y);
});
