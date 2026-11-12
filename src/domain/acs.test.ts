import test from 'node:test';
import assert from 'node:assert/strict';
import { CBO_ACS, isCargoAcs } from './acs';

test('ACS é identificado somente pelo CBO 515105', () => {
  assert.equal(CBO_ACS, '515105');
  assert.equal(isCargoAcs('515105'), true);
  assert.equal(isCargoAcs(' 515105 '), true);
  assert.equal(isCargoAcs('322255'), false);
  assert.equal(isCargoAcs('225142'), false);
  assert.equal(isCargoAcs(null), false);
  assert.equal(isCargoAcs(undefined), false);
});
