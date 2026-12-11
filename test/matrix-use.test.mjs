import assert from 'node:assert/strict';
import test from 'node:test';
import {useShare} from '../map.js';

test('a publishable last-time share includes 0% and 100% at the ten-answer minimum', () => {
  const share = (yes, no) => useShare({state: 'available', n: yes + no, counts: {yes, no}});
  assert.equal(share(0, 10), 0);
  assert.equal(share(10, 0), 1);
  assert.equal(share(4, 6), 0.4);
});

test('only disclosed, internally consistent poll counts can publish a matrix percentage', () => {
  for (const cell of [
    undefined,
    {state: 'empty', n: 0, counts: null},
    {state: 'suppressed', n: null, counts: null},
    {state: 'suppressed', n: 10, counts: {yes: 5, no: 5}},
    {state: 'available', n: 9, counts: {yes: 4, no: 5}},
    {state: 'available', n: 10, counts: null},
    {state: 'available', n: 10, counts: {yes: 10}},
    {state: 'available', n: 10, counts: {yes: 4, no: 5}},
    {state: 'available', n: 10, counts: {yes: -1, no: 11}},
    {state: 'available', n: 10, counts: {yes: 4.5, no: 5.5}},
    {state: 'available', n: 10, counts: [5, 0, 0, 0, 5]}
  ]) assert.equal(useShare(cell), null);
});
