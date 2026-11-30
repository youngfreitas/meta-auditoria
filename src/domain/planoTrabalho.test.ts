import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modeloParaCompetencia, selecionarItensDoModelo, servicosAceitos, ADITIVO_01_INICIO } from './planoTrabalho';
import { ITENS_ADITIVO, ITENS_ORIGINAL, CARGOS, type ItemSeed } from '../server/seeds/contrato69_2025';

const modelos = [
  { id: 'original', vigencia_inicio: '' },
  { id: 'aditivo', vigencia_inicio: ADITIVO_01_INICIO },
];

test('modeloParaCompetencia: junho/2026 usa o original; julho/2026 o aditivo', () => {
  assert.equal(modeloParaCompetencia(2026, 6, modelos)?.id, 'original');
  assert.equal(modeloParaCompetencia(2026, 7, modelos)?.id, 'aditivo');
  assert.equal(modeloParaCompetencia(2025, 3, modelos)?.id, 'original');
  assert.equal(modeloParaCompetencia(2027, 1, modelos)?.id, 'aditivo');
  assert.equal(modeloParaCompetencia(2026, 7, []), null);
});

test('modeloParaCompetencia: não depende da ordem da lista', () => {
  assert.equal(modeloParaCompetencia(2026, 8, [...modelos].reverse())?.id, 'aditivo');
});

const comoSelecionavel = (itens: ItemSeed[]) =>
  itens.map((i) => ({ ...i, cargo_id: i.cargo_key ? CARGOS[i.cargo_key].id : null }));
const aditivo = comoSelecionavel(ITENS_ADITIVO);
const original = comoSelecionavel(ITENS_ORIGINAL);
const metaMensal = (it: { quantidade_referencia: number | null; periodicidade: string }) =>
  (it.quantidade_referencia ?? 0) * (it.periodicidade === 'semanal' ? 4 : 1);

test('Psiquiatra 40h do CAPS-AD: aditivo = 170; 20h = 80; original = 200', () => {
  const v = (ch: number) => ({ cargo_id: CARGOS.PSIQUIATRA.id, carga_horaria: ch, servicos: servicosAceitos('CAPS_AD', 'lote-2') });
  const at = (itens: typeof aditivo, ch: number) => selecionarItensDoModelo(itens, v(ch)).filter((i) => i.unidade_medida === 'atendimentos');
  assert.deepEqual(at(aditivo, 40).map(metaMensal), [170]);
  assert.deepEqual(at(aditivo, 20).map(metaMensal), [80]);
  assert.deepEqual(at(original, 40).map(metaMensal), [200]);
  assert.equal(selecionarItensDoModelo(aditivo, v(30)).length, 0, 'carga horária sem correspondência não recebe meta');
});

test('Psicólogo da UNIR não recebe meta de CAPS nem de Oncologia', () => {
  const v = { cargo_id: CARGOS.PSICOLOGO.id, carga_horaria: 40, servicos: servicosAceitos('UNIR', 'lote-2') };
  const sel = selecionarItensDoModelo(aditivo, v);
  assert.ok(sel.length > 0);
  assert.ok(sel.every((i) => i.servico === 'UNIR'));
  assert.deepEqual(sel.map(metaMensal), [190]);
  // no contrato original a UNIR não tem Psicólogo
  assert.equal(selecionarItensDoModelo(original, v).length, 0);
});

test('ASB: original tem metas; aditivo não tem nenhuma', () => {
  const v = { cargo_id: CARGOS.ASB.id, carga_horaria: 40, servicos: servicosAceitos(null, 'lote-1') };
  assert.ok(selecionarItensDoModelo(original, v).length > 0);
  assert.equal(selecionarItensDoModelo(aditivo, v).length, 0);
});

test('ACS de unidade do Lote 1 sem serviço definido é tratado como APS', () => {
  const v = { cargo_id: CARGOS.ACS.id, carga_horaria: 40, servicos: servicosAceitos(null, 'lote-1') };
  const visita = selecionarItensDoModelo(aditivo, v).find((i) => i.descricao === 'Visita domiciliar');
  assert.equal(visita?.quantidade_referencia, 40);
  assert.equal(selecionarItensDoModelo(aditivo, { ...v, servicos: servicosAceitos(null, 'lote-2') }).length, 0);
});

test('unidade do serviço eMulti recebe as metas de eMulti, não as de APS', () => {
  assert.deepEqual(servicosAceitos('EMULTI', 'lote-1'), ['EMULTI']);
  const fisio = selecionarItensDoModelo(aditivo, { cargo_id: CARGOS.FISIO.id, carga_horaria: 30, servicos: ['EMULTI'] });
  assert.ok(fisio.length === 1 && fisio[0].servico === 'EMULTI');
});

test('metas cadastradas à mão (sem serviço e sem carga) valem para qualquer vínculo do cargo', () => {
  const manual = [{ cargo_id: 'x', natureza: 'individual', servico: null, carga_horaria_ref: null }];
  assert.equal(selecionarItensDoModelo(manual, { cargo_id: 'x', carga_horaria: 20, servicos: [] }).length, 1);
});
