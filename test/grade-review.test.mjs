import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {agreementStats, compareGrades, gradeReviewPath} from '../scripts/publication/grade-review.mjs';
import {evidenceTable} from '../scripts/publication/downloads.mjs';
import {sourceDisplayValue} from '../source-metadata.js';

const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const {areas} = await read('evidence.json');
const [packet, editorial, blind, resolutions] = await Promise.all(['blind-packet', 'editorial-grades', 'blind-ratings', 'decisions']
  .map(name => read(gradeReviewPath + name + '.json')));
const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, skill])));

test('only task definitions, bibliographic records and the rubric went into the blind packet', () => {
  for (const item of packet.tasks) {
    assert.deepEqual(Object.keys(item).sort(), ['id', 'sources', 'task', 'title']);
    for (const record of item.sources) {
      for (const key of Object.keys(record)) assert.ok(['title', 'author', 'year', 'url', 'doi', 'dataUrl'].includes(key));
    }
  }
});

test('the consistency check uses the paired pre-adjudication grades and the edition 3.1 decisions', () => {
  const review = compareGrades(packet, editorial, blind, resolutions);
  assert.equal(review.rows.length, 22);
  assert.deepEqual(review.margins, [
    {grade: 'B', editorial: 1, model: 2},
    {grade: 'C', editorial: 13, model: 15},
    {grade: 'No direct evidence', editorial: 8, model: 5}
  ]);
  assert.equal(review.matches, 18);
  assert.equal(review.observed, 18 / 22);
  assert.equal(review.expected, 237 / 484);
  assert.equal(review.kappa, 159 / 247);
  assert.deepEqual([review.differences, review.higher, review.retained], [4, 4, 3]);
  assert.deepEqual(review.sensitivity.map(value => value.toFixed(2)), ['0.59', '0.72']);
  for (const row of review.rows) {
    if (row.first !== row.second.grade) assert.ok(row.resolution?.note);
  }
  assert.throws(() => compareGrades(packet, editorial, {...blind, ratings: blind.ratings.slice(1)}, resolutions));
});

test('unweighted kappa measures improvement over marginal agreement', () => {
  const rows = pairs => pairs.map(([first, model]) => ({first, second: {grade: model}}));
  assert.equal(agreementStats(rows([['C', 'B'], ['B', 'B'], ['C', 'C'], ['B', 'C']])).kappa, 0);
  assert.equal(agreementStats(rows([['C', 'C'], ['B', 'B']])).kappa, 1);
  assert.equal(agreementStats(rows([['C', 'C'], ['C', 'C']])).kappa, null);
});

test('edition 3.2 reclassifies the monitoring evidence without replacing its edition 3.1 grade', () => {
  const review = compareGrades(packet, editorial, blind, resolutions);
  const changed = review.rows.filter(row => row.final !== skills.get(row.task.id).grade);
  assert.deepEqual(changed.map(row => [row.task.id, row.final]), [['monitor-ai', 'C']]);
  const monitoring = skills.get('monitor-ai');
  assert.equal(monitoring.grade, 'No direct evidence');
  assert.equal(monitoring.stance, 'Pilot first');
  const source = monitoring.evidence.find(record => record.title.includes('Economic primitives'));
  assert.deepEqual([source.role, source.directness, source.vendorAuthored, source.developerEvaluated],
    ['Usage signal', 'Usage proxy', 'yes', true]);
  assert.equal(monitoring.evidence.some(record => record.role === 'Assistance evidence'), false);
  assert.equal(skills.get('design-surveys').grade, 'B');
});

test('vendor and self-evaluation flags remain distinct in records and exports', () => {
  const jobs = skills.get('harmonize-jobs');
  const survey = skills.get('design-surveys');
  const skape = jobs.evidence.find(s => s.doi === '10.18653/v1/2024.nlp4hr-1.4');
  assert.equal(jobs.grade, 'C');
  assert.equal(jobs.stance, 'Pilot first');
  assert.equal(skape.publicationStatus, 'Workshop paper');
  assert.deepEqual([skape.vendorAuthored, skape.developerEvaluated], ['no', true]);
  assert.deepEqual(survey.evidence.filter(s => s.role === 'Assistance evidence').map(s => s.developerEvaluated), [true, true, true]);
  const usage = survey.evidence.find(s => s.role === 'Usage signal');
  assert.deepEqual([sourceDisplayValue(usage, 'vendorAuthored'), sourceDisplayValue(usage, 'developerEvaluated')], ['Yes', 'No']);
  const csv = evidenceTable(areas);
  assert.match(csv.split('\n')[0], /"source_vendorAuthored","source_developerEvaluated"/);
  assert.doesNotMatch(csv.split('\n')[0], /source_independence/);
  assert.match(csv, /"yes","false"/);
});

test('the five Edition 4.0 tasks have a separate blind packet and no inherited Edition 3.1 decisions', async () => {
  const read = async file => JSON.parse(await readFile(new URL('../reviews/2026-12-11-new-skills/' + file + '.json', import.meta.url), 'utf8'));
  const {tasks, rubric} = await read('blind-packet');
  const {ratings} = await read('blind-ratings');
  const {grades} = await read('editorial-grades');
  assert.deepEqual(rubric, packet.rubric);
  const added = ['diagnose-changes', 'predict-outcomes', 'validate-dashboards', 'automate-workflows', 'monitor-systems'];
  for (const id of added) assert.ok(skills.has(id) && !packet.tasks.some(t => t.id === id));
  assert.equal(added.length, 5);
  assert.deepEqual(tasks.map(t => t.id).sort(), added.sort());
  assert.deepEqual(ratings.map(r => r.id).sort(), added.sort());
  assert.equal(new Set(Object.values(grades)).size, 1);
  for (const task of tasks) {
    assert.deepEqual(Object.keys(task).sort(), ['id', 'sources', 'task', 'title']);
    for (const source of task.sources) {
      for (const field of Object.keys(source)) assert.ok(['title','author','year','url','doi','dataUrl'].includes(field));
    }
    const result = ratings.find(r => r.id === task.id);
    assert.ok(result.rationale.trim());
    assert.equal(result.grade, grades[task.id]);
    assert.equal(result.grade, 'C');
  }
});

test('the five Edition 4.1 pilots retain their grades with the added factor analysis study', () => {
  const ids = ['analyze-surveys', 'check-scales', 'plan-studies', 'model-costs', 'explore-data'];
  const sources = new Set();
  for (const id of ids) {
    const task = skills.get(id);
    assert.ok(!packet.tasks.some(t => t.id === id));
    assert.equal(task.grade, 'C');
    assert.equal(task.stance, 'Pilot first');
    assert.ok(task.pilot.stop && task.gradeRationale);
    assert.ok(task.evidence.some(s => s.role === 'Assistance evidence'));
    for (const source of task.evidence) sources.add(source.doi);
  }
  assert.ok(sources.has('10.1177/00131644241302721'));
  assert.equal(sources.size, 12);
});

test('every grade has a rationale and only relevant evaluations count toward coverage', () => {
  for (const task of skills.values()) {
    assert.ok(task.gradeRationale?.trim(), task.id);
    const studies = task.evidence.filter(e => e.role === 'Assistance evidence');
    assert.equal(studies.length > 0, task.grade !== 'No direct evidence', task.id);
    if (task.grade === 'C') assert.ok(studies.every(e => ['Adjacent task', 'Proxy benchmark'].includes(e.directness)), task.id);
  }
  const sources = id => skills.get(id).evidence;
  assert.equal(sources('query-hr-data').find(e => e.author.startsWith('Visier')).role, 'Usage signal');
  assert.equal(sources('check-scales').find(e => e.model.includes('Sentence-BERT')).role, 'Context');
  assert.equal(sources('harmonize-jobs')[0].doi, '10.1609/icwsm.v20i1.42622');
  assert.equal(sources('plan-studies').find(e => e.doi === '10.35566/jbds/jikim').freshness, 'Historical');
});

test('each time-saving target includes the cost of rejected work and fallback', () => {
  for (const id of ['query-hr-data', 'write-analysis-code', 'design-surveys', 'build-charts', 'code-comments', 'write-briefs']) {
    const {outcome, stop} = skills.get(id).pilot;
    assert.match(outcome, /rejected work.*manual fallback/);
    assert.match(outcome, /zero accepted units/);
    assert.match(stop, /per accepted/);
    assert.doesNotMatch(stop, /median/);
  }
});
