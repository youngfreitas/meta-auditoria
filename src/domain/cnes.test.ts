import test from 'node:test';
import assert from 'node:assert/strict';
import { validarCnes } from './cnes';

test('CNES obrigatório, só dígitos, completa com zeros', () => {
  assert.deepEqual(validarCnes('2080130'), { cnes: '2080130', erro: null });
  assert.deepEqual(validarCnes('80130'), { cnes: '0080130', erro: null });
  assert.equal(validarCnes('').erro, 'Informe o CNES da unidade.');
  assert.equal(validarCnes(null).erro, 'Informe o CNES da unidade.');
  assert.ok(validarCnes('208-013').erro);
  assert.ok(validarCnes('12345678').erro);
  assert.ok(validarCnes('0000').erro);
});
