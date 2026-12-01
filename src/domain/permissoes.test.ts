import test from 'node:test';
import assert from 'node:assert/strict';
import { pode, rotuloPerfil } from './permissoes';

test('matriz de permissões', () => {
  assert.ok(pode('operador', 'admin.usuarios'));
  assert.ok(!pode('auditor', 'admin.usuarios'));
  assert.ok(pode('auditor', 'cadastro.rede'));
  assert.ok(!pode('acompanhamento', 'cadastro.rede'));
  assert.ok(pode('acompanhamento', 'producao.lancar'));
  assert.ok(!pode('acompanhamento', 'producao.importar'));
  assert.ok(pode('auditor', 'producao.importar'));
  assert.ok(!pode('auditor', 'competencia.reabrir'));
  assert.ok(!pode('auditor', 'contrato.editar'));
  assert.ok(!pode('dev', 'admin.usuarios'), 'perfil legado não vale');
  assert.ok(!pode(undefined, 'producao.lancar'));
});

test('rótulos aceitam perfis legados', () => {
  assert.equal(rotuloPerfil('dev'), 'Operador');
  assert.equal(rotuloPerfil('padrao'), 'Acompanhamento');
  assert.equal(rotuloPerfil('auditor'), 'Auditor');
});
