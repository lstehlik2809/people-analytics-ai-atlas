import test from 'node:test';
import assert from 'node:assert/strict';
import {drawTasks} from '../poll.js';

test('sampling omits earlier answers and uses all available tasks when fewer than three remain', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const answered = {b:{used:'not-recent'}, d:{used:'yes'}};
  assert.deepEqual(drawTasks(ids, answered, () => 0.99), ['c', 'a']);
  assert.deepEqual(drawTasks(ids, {...answered, a:{}, c:{}}), []);
  assert.deepEqual(ids, ['a', 'b', 'c', 'd']);
});

test('each ordered draw from four eligible tasks occurs exactly once across all 4×3×2 choices', () => {
  const orders = new Set();
  for (let i=0; i<4; i++) for (let j=0; j<3; j++) for (let k=0; k<2; k++) {
    const choices = [(i+.5)/4, (j+.5)/3, (k+.5)/2];
    const sample = drawTasks(['a','b','c','d','anchor'], {anchor:{}}, () => choices.shift());
    assert.equal(new Set(sample).size, 3);
    assert.ok(!sample.includes('anchor'));
    orders.add(sample.join(''));
  }
  assert.equal(orders.size, 24);
});
