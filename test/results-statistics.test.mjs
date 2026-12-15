import assert from 'node:assert/strict';
import test from 'node:test';
import {disclosedCounts} from '../results.js';
import {jeffreysInterval} from '../poll-interval.js';

test('equal-tailed Jeffreys intervals match reference beta quantiles', () => {
  // scipy.stats.beta.ppf([.025, .975], yes + .5, n - yes + .5)
  for (const [yes, n, lower, upper] of [
    [0, 5, 0.00009342060003954474, 0.37937714229903935],
    [1, 5, 0.02251276599915512, 0.6286264006319943],
    [3, 5, 0.20941666407600484, 0.905609672655656],
    [5, 5, 0.6206228577009606, 0.9999065793999604],
    [10, 20, 0.29337648473319405, 0.7066235152668059],
    [35, 100, 0.26184561012432134, 0.446696811880339],
    [500, 1000, 0.46904771269911394, 0.5309522873008861],
    [0, 100000, 4.910333297971967e-9, 0.000025119052649257954],
    [100000, 1000000, 0.09941316855795058, 0.10058914688223708]
  ]) {
    const [low, high] = jeffreysInterval(yes, n);
    assert.ok(Math.abs(low - lower) < 1e-10, 'lower ' + yes + '/' + n);
    assert.ok(Math.abs(high - upper) < 1e-10, 'upper ' + yes + '/' + n);
  }
});

test('both bounds increase with the Yes count and reflect when votes are reversed', () => {
  let previous = [0, 0];
  for (let yes = 0; yes <= 50; yes++) {
    const bounds = jeffreysInterval(yes, 50);
    const reverse = jeffreysInterval(50 - yes, 50);
    assert.ok(bounds[0] < bounds[1] && bounds[1] < 1);
    assert.ok(bounds.every((x, i) => x > previous[i] && Math.abs(x + reverse[1-i] - 1) < 1e-12));
    previous = bounds;
  }
});

test('reject invalid vote totals', () => {
  for (const pair of [[0, 0], [1, -1], [6, 5], [-1, 5], [1.1, 5], [0, NaN]]) {
    assert.throws(() => jeffreysInterval(...pair), RangeError);
  }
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
    {state: 'available', n: 4, counts: {...counts, 'light-edits': 0}},
    {state: 'available', n: 11, counts},
    {state: 'available', n: 10, counts: {...counts, 'not-usable': undefined, 'light-edits': 7}},
    {state: 'available', n: 10, counts: {...counts, 'light-edits': 6.5, 'not-usable': 0.5}}
  ]) assert.equal(disclosedCounts(summary, keys), null);
});
