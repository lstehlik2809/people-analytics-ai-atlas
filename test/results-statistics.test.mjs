import assert from 'node:assert/strict';
import test from 'node:test';
import {disclosedCounts, wilsonInterval} from '../results.js';

test('Wilson intervals use respondent counts, including at the scale endpoints', () => {
  const [low, high] = wilsonInterval(10, 20);
  assert.ok(Math.abs(low - 0.299298) < 0.000001);
  assert.ok(Math.abs(high - 0.700702) < 0.000001);
  assert.equal(wilsonInterval(0, 10)[0], 0);
  assert.ok(Math.abs(wilsonInterval(0, 10)[1] - 0.277533) < 0.000001);
  assert.equal(wilsonInterval(10, 10)[1], 1);
});

test('only disclosed, internally consistent follow-up distributions are shown', () => {
  const keys = ['light-edits', 'substantial-fixes', 'error-caught', 'not-usable'];
  const counts = {'light-edits': 6, 'substantial-fixes': 2, 'error-caught': 1, 'not-usable': 1};
  assert.deepEqual(disclosedCounts({state: 'available', n: 10, counts}, keys), [6, 2, 1, 1]);
  for (const summary of [
    undefined,
    {state: 'empty', n: 0, counts: null},
    {state: 'suppressed', n: null, counts: null},
    {state: 'suppressed', n: 10, counts},
    {state: 'available', n: 9, counts: {...counts, 'light-edits': 5}},
    {state: 'available', n: 11, counts},
    {state: 'available', n: 10, counts: {...counts, 'not-usable': undefined, 'light-edits': 7}},
    {state: 'available', n: 10, counts: {...counts, 'light-edits': 6.5, 'not-usable': 0.5}}
  ]) assert.equal(disclosedCounts(summary, keys), null);
});
