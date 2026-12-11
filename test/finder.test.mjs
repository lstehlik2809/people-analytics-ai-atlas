import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {findSkills} from '../finder.js';

const {areas} = JSON.parse(readFileSync(new URL('../evidence.json', import.meta.url), 'utf8'));
const top = query => findSkills(areas, query)[0]?.skill.id;

test('everyday task words find the matching skill first', () => {
  assert.equal(top('SQL'), 'query-hr-data');
  assert.equal(top('survey items'), 'design-surveys');
  assert.equal(top('attrition'), 'forecast-demand');
  assert.equal(top('python'), 'write-analysis-code');
  assert.equal(top('R'), 'write-analysis-code');
  assert.equal(top('pay gap'), 'audit-fairness');
  assert.equal(top('dashboard'), 'build-charts');
});

test('every query word must match, and empty or unknown queries return nothing', () => {
  assert.deepEqual(findSkills(areas, ''), []);
  assert.deepEqual(findSkills(areas, 'xyzzy'), []);
  assert.deepEqual(findSkills(areas, 'survey xyzzy'), []);
  assert.ok(findSkills(areas, 'code').length <= 6);
});
