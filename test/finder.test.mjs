import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {findSkills} from '../finder.js';

const {areas} = JSON.parse(readFileSync(new URL('../evidence.json', import.meta.url), 'utf8'));
const top = query => findSkills(areas, query)[0]?.skill.id;

test('everyday task words find the matching skill first', () => {
  assert.equal(top('SQL'), 'query-hr-data');
  assert.equal(top('survey items'), 'design-surveys');
  assert.equal(top('attrition'), 'predict-outcomes');
  assert.equal(top('python'), 'write-analysis-code');
  assert.equal(top('R'), 'write-analysis-code');
  assert.equal(top('pay gap'), undefined);
  assert.equal(top('pay equity'), undefined);
  assert.equal(top('adverse impact'), 'audit-fairness');
  assert.equal(top('dashboard'), 'validate-dashboards');
});

test('every query word must match, and empty or unknown queries return nothing', () => {
  assert.deepEqual(findSkills(areas, ''), []);
  assert.deepEqual(findSkills(areas, 'xyzzy'), []);
  assert.deepEqual(findSkills(areas, 'survey xyzzy'), []);
  assert.ok(findSkills(areas, 'code').length <= 6);
});

test('practitioner phrases, plurals and punctuated names lead to their intended tasks', () => {
  for (const [query, expected] of [
    ['summarize comments', 'interpret-feedback'],
    ['summarise employee feedback', 'interpret-feedback'],
    ['dashboard validation', 'validate-dashboards'],
    ['why did turnover increase', 'diagnose-changes'],
    ['employee turnover prediction', 'predict-outcomes'],
    ['exit interviews', 'analyze-interviews'],
    ['employee retention', 'design-measures'],
    ['engagement survey', 'design-surveys'],
    ['engagement surveys', 'design-surveys'],
    ['engagement survey analysis', 'analyze-surveys'],
    ['survey analysis', 'analyze-surveys'],
    ['factor analysis', 'check-scales'],
    ['exploratory data analysis', 'explore-data'],
    ['sample size', 'plan-studies'],
    ['ROI', 'model-costs'],
    ['employee comments', 'code-comments'],
    ['workforce forecasting', 'forecast-demand'],
    ['HR dashboards', 'validate-dashboards'],
    ['Power BI', 'validate-dashboards'],
    ['why did turnover rise', 'diagnose-changes'],
    ['predictive modelling', 'predict-outcomes'],
    ['AI deployment', 'monitor-systems'],
    ['data pipeline', 'automate-workflows'],
    ['headcount reporting', 'query-hr-data'],
    ['A/B test', 'estimate-impact'],
    ['O*NET', 'harmonize-jobs'],
    ['data quality', 'validate-data'],
    ['KPIs', 'design-measures'],
    ['manager briefing', 'write-briefs']
  ]) assert.equal(top(query), expected, query);
  assert.deepEqual(findSkills(areas, 'O*NET unknown'), []);
  assert.deepEqual(findSkills(areas, '*** /'), []);
});

test('every skill is found by its own name and the full UI list can include matches beyond six', () => {
  for (const skill of areas.flatMap(area => area.skills)) assert.equal(top(skill.title), skill.id);
  const matches = findSkills(areas, 'data', Infinity);
  assert.ok(matches.length > 6);
  assert.equal(new Set(matches.map(item => item.skill.id)).size, matches.length);
  assert.deepEqual(findSkills(areas, 'data'), matches.slice(0, 6));
});
