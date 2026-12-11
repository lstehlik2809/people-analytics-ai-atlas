import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {compareGrades, gradeReviewPath} from '../scripts/publication/grade-review.mjs';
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

test('agreement uses frozen ratings and every disagreement has a published decision', () => {
  const review = compareGrades(packet, editorial, blind, resolutions);
  assert.equal(review.rows.length, 22);
  const matches = packet.tasks.filter(task => editorial.grades[task.id] === blind.ratings.find(r => r.id === task.id).grade);
  assert.equal(review.matches, matches.length);
  for (const row of review.rows) {
    assert.equal(skills.get(row.task.id).grade, row.final);
    if (row.first !== row.second.grade) assert.ok(row.resolution?.note);
  }
  assert.throws(() => compareGrades(packet, editorial, {...blind, ratings: blind.ratings.slice(1)}, resolutions));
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
