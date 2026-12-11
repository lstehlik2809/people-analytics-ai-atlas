import assert from 'node:assert/strict';
import test from 'node:test';
import {medianBands, wilsonInterval} from '../results.js';

test('Wilson intervals use respondent counts, including at the scale endpoints', () => {
  const [low, high] = wilsonInterval(10, 20);
  assert.ok(Math.abs(low - 0.299298) < 0.000001);
  assert.ok(Math.abs(high - 0.700702) < 0.000001);
  assert.equal(wilsonInterval(0, 10)[0], 0);
  assert.ok(Math.abs(wilsonInterval(0, 10)[1] - 0.277533) < 0.000001);
  assert.equal(wilsonInterval(10, 10)[1], 1);
});

test('median summary preserves both middle bands, ties and the ordinal uncertainty interval', () => {
  assert.deepEqual(medianBands([5, 0, 0, 0, 5], 10), {middle: [0, 4], interval: [0, 4]});
  assert.deepEqual(medianBands([0, 0, 20, 0, 0], 20), {middle: [2, 2], interval: [2, 2]});
  assert.deepEqual(medianBands([1, 2, 10, 6, 1], 20), {middle: [2, 2], interval: [2, 3]});
});
