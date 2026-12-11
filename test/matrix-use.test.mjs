import assert from 'node:assert/strict';
import test from 'node:test';
import {useShare} from '../map.js';

test('a publishable any-use share includes 0% and 100% at the ten-response minimum', () => {
  const share = counts => useShare({state: 'available', n: 10, counts});
  assert.equal(share([10, 0, 0, 0, 0]), 0);
  assert.equal(share([0, 4, 3, 2, 1]), 1);
  assert.equal(share([6, 1, 1, 1, 1]), 0.4);
});

test('only disclosed, internally consistent wave distributions can publish a matrix percentage', () => {
  for (const cell of [
    undefined,
    {state: 'empty', n: 0, counts: null},
    {state: 'suppressed', n: null, counts: null},
    {state: 'suppressed', n: 10, counts: [10, 0, 0, 0, 0]},
    {state: 'available', n: 9, counts: [9, 0, 0, 0, 0]},
    {state: 'available', n: 10, counts: null},
    {state: 'available', n: 10, counts: [9, 0, 0, 0]},
    {state: 'available', n: 10, counts: [8, 0, 1, 0, 0]},
    {state: 'available', n: 10, counts: [9, -1, 0, 0, 2]},
    {state: 'available', n: 10, counts: [9, 0, 0.5, 0.5, 0]}
  ]) assert.equal(useShare(cell), null);
});
