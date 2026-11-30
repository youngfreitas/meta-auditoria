import test from 'node:test';
import assert from 'node:assert/strict';
import { equipeConflitante, type VinculoEquipe } from './equipes';

const v = (id: string, prof: string, team: string | null, comp = '2026-03'): VinculoEquipe => ({ id, competencia_id: comp, professional_id: prof, team_id: team });
const q = (o: Partial<Parameters<typeof equipeConflitante>[1]> = {}) => ({ competencia_id: '2026-03', professional_id: 'p1', team_id: 'sumare', ...o });

test('sem outros vínculos: não há conflito', () => {
  assert.equal(equipeConflitante([], q()), null);
});

test('mesmo profissional em outra equipe na mesma competência: conflito', () => {
  const lista = [v('a', 'p1', 'cicero')];
  assert.equal(equipeConflitante(lista, q())?.id, 'a');
});

test('mesma equipe não conflita', () => {
  assert.equal(equipeConflitante([v('a', 'p1', 'sumare')], q()), null);
});

test('vínculo sem equipe não conta', () => {
  assert.equal(equipeConflitante([v('a', 'p1', null)], q()), null);
});

test('o próprio vínculo é ignorado (troca de equipe)', () => {
  assert.equal(equipeConflitante([v('a', 'p1', 'cicero')], q({ vinculo_id: 'a' })), null);
});

test('outro profissional ou outra competência não conflita', () => {
  assert.equal(equipeConflitante([v('a', 'p2', 'cicero'), v('b', 'p1', 'cicero', '2026-02')], q()), null);
});
