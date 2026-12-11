import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {readRoute, routeHash} from '../routes.js';
import {profiles} from '../survey.js';

const {areas} = JSON.parse(await readFile(new URL('../evidence.json', import.meta.url), 'utf8'));
const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, {area, skill}])));
const parse = hash => readRoute(hash, skills, areas, profiles);

test('every skill and worked pilot has a durable URL and the fields its view renders', () => {
  for (const [id, {skill}] of skills) {
    assert.equal(parse(routeHash('map', id)).skillId, id);
    for (const field of ['title', 'evidenceSummary', 'aiUse', 'outputCheck']) {
      assert.ok(skill[field]?.trim(), id + ' is missing ' + field);
    }
    assert.ok(skill.evidence.length >= 1);
    for (const source of skill.evidence) {
      assert.equal(new URL(source.url).protocol, 'https:');
      assert.ok(source.finding && source.limit && source.year);
    }
  }
  for (const id of ['query-hr-data', 'write-briefs']) {
    assert.equal(parse(routeHash('pilot', id)).page, 'pilot');
    const {pilot} = skills.get(id).skill;
    for (const field of ['question', 'input', 'baseline', 'check', 'outcome', 'stop']) {
      assert.ok(pilot[field]?.trim(), id + ' pilot is missing ' + field);
    }
  }
});

test('the evidence, rating and results links keep the skill and public cohorts', () => {
  const filters = {teamSize: '2-5', companySize: '<250', hq: 'europe'};
  const context = {filters, compareTeamSize: '16+', ratings: {'write-briefs': 5}, review: 'all'};
  for (const page of ['map', 'survey', 'results']) {
    const hash = routeHash(page, 'write-briefs', context);
    assert.doesNotMatch(hash, /ratings|review/);
    assert.deepEqual(parse(hash), {page, skillId: 'write-briefs', area: '', filters, compareTeamSize: '16+'});
  }
});

test('legacy section links work and unsupported comparisons never become filters', () => {
  for (const page of ['map', 'survey', 'methods', 'results']) {
    assert.equal(parse('#' + page).page, page);
  }
  assert.equal(parse('#map?area=analysis').area, 'analysis');
  assert.equal(parse('#results?compareTeamSize=6-15').compareTeamSize, '');
  assert.equal(parse('#results?teamSize=2-5&compareTeamSize=2-5').compareTeamSize, '');
  assert.deepEqual(parse('#results/unknown?teamSize=123&hq=private-answer').filters, {});
  assert.equal(parse('#pilot/evaluate-selection').page, 'map');
});
