import test from 'node:test';
import assert from 'node:assert/strict';
import { validarEnquadramento, type InstrumentosContrato } from './enquadramento';

const contrato: InstrumentosContrato = { termo_referencia_id: 'tr1', aditivo_ids: ['ad1'], apostilamento_ids: ['ap1'] };

test('enquadramento válido só com contrato', () => {
  assert.deepEqual(validarEnquadramento({ contract_id: 'c1' }, contrato), []);
});
test('exige contrato', () => {
  assert.equal(validarEnquadramento({}, null).length, 1);
});
test('aditivo, apostilamento e TR de outro contrato são recusados', () => {
  const e = validarEnquadramento({ contract_id: 'c1', aditivo_id: 'x', apostilamento_id: 'y', termo_referencia_id: 'z' }, contrato);
  assert.equal(e.length, 3);
});
test('instrumentos do próprio contrato são aceitos', () => {
  assert.deepEqual(validarEnquadramento({ contract_id: 'c1', aditivo_id: 'ad1', apostilamento_id: 'ap1', termo_referencia_id: 'tr1' }, contrato), []);
});
test('data_fim >= data_inicio', () => {
  assert.equal(validarEnquadramento({ contract_id: 'c1', data_inicio: '2026-05-01', data_fim: '2026-04-01' }, contrato).length, 1);
  assert.deepEqual(validarEnquadramento({ contract_id: 'c1', data_inicio: '2026-05-01', data_fim: '2026-05-01' }, contrato), []);
});
