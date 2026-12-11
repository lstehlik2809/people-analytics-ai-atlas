import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {mapView, readRoute, routeHash} from '../routes.js';
import {oversightArea, workflowPhases} from '../workflow.js';
import {profiles} from '../survey.js';

const {areas} = JSON.parse(await readFile(new URL('../evidence.json', import.meta.url), 'utf8'));
const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, {area, skill}])));
const parse = hash => readRoute(hash, skills, areas, profiles);

test('every skill and worked pilot has a durable URL and the fields its view renders', () => {
  for (const [id, {skill}] of skills) {
    assert.equal(parse(routeHash('map', id)).skillId, id);
    for (const field of ['title', 'evidenceSummary', 'aiUse', 'outputCheck', 'grade', 'risk', 'stance', 'verdict', 'failureMode', 'starterPrompt', 'lastReviewed']) {
      assert.ok(skill[field]?.trim(), id + ' is missing ' + field);
    }
    assert.ok(skill.checklist?.length);
    assert.ok(skill.evidence.length >= 1);
    for (const source of skill.evidence) {
      assert.equal(new URL(source.url).protocol, 'https:');
      assert.ok(source.finding && source.limit && source.year);
      for (const field of ['role', 'directness', 'design', 'provenance', 'publicationStatus', 'model']) {
        assert.ok(source[field]?.trim(), source.title + ' lacks ' + field);
      }
      assert.ok(['yes', 'no', 'mixed'].includes(source.vendorAuthored));
      assert.equal(typeof source.developerEvaluated, 'boolean');
      assert.equal(new URL(source.provenanceUrl).protocol, 'https:');
      assert.equal(Object.hasOwn(source, 'independence'), false);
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

test('company-size and region comparisons survive a deep link while matrix selections round trip', () => {
  for (const [dimension, key, base, second] of [['companySize', 'compareCompanySize', '<250', '10000+'], ['hq', 'compareHq', 'asia', 'europe']]) {
    const route = parse(routeHash('results', 'query-hr-data', {filters: {[dimension]: base}, [key]: second}));
    assert.equal(route[key], second);
    assert.equal(route.filters[dimension], base);
    assert.equal(parse(routeHash('map', 'query-hr-data', route))[key], second);
    assert.equal(parse(routeHash('results', '', {filters: {}, [key]: second}))[key], undefined);
  }
  const matrix = {area: 'data', stance: 'Pilot first', pilots: true, matrixSort: '-use'};
  const route = parse(routeHash('map', 'query-hr-data', matrix));
  for (const [field, value] of Object.entries(matrix)) assert.equal(route[field], value);
  assert.equal(parse('#methods/rubric').section, 'rubric');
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

test('the workflow covers every work area once and legacy matrix links still open the table', () => {
  assert.deepEqual([...workflowPhases.flatMap(([, ids]) => ids), oversightArea].sort(), areas.map(a => a.id).sort());
  assert.equal(mapView(parse('#map')), 'workflow');
  for (const hash of ['#map?sort=grade', '#map?area=data', '#map?pilots=1', '#map?view=matrix']) {
    const route = parse(hash);
    assert.equal(mapView(route), 'matrix');
    assert.equal(mapView(parse(routeHash('map', 'query-hr-data', route))), 'matrix');
  }
  assert.equal(mapView(parse('#map?view=workflow&area=data&stage=listening')), 'workflow');
  assert.equal(parse('#map?stage=unknown').stage, undefined);
});

test('skill, pilot, cohort and list context round-trip through the survey, results and methods', () => {
  const matrix = parse('#map?view=matrix&stage=listening&area=data&sort=-risk&stance=Pilot+first&pilots=1&hq=asia&compareHq=europe');
  const skill = 'query-hr-data';
  const detail = parse(routeHash('map', skill, matrix));
  const survey = parse(routeHash('survey', skill, detail));
  const results = parse(routeHash('results', skill, survey));
  assert.deepEqual(parse(routeHash('map', skill, results)), detail);
  assert.deepEqual(parse(routeHash('map', '', results)), matrix);
  const methods = parse(routeHash('methods', 'rubric', results));
  assert.deepEqual(methods.from, {page: 'results', skillId: skill});
  assert.deepEqual(parse(routeHash(methods.from.page, methods.from.skillId, methods)), results);
  const pilot = parse(routeHash('pilot', skill, matrix));
  assert.deepEqual(pilot.from, {page: 'map', skillId: ''});
  assert.deepEqual(parse(routeHash('survey', skill, pilot)).from, {page: 'pilot', skillId: skill});
  assert.equal(parse('#methods/rubric?from=https%3A%2F%2Fexample.com').from, undefined);
  assert.equal(parse('#methods/rubric?from=map%2Fmissing').from, undefined);
  assert.equal(parse('#survey/design-surveys?from=pilot%2Fquery-hr-data').from, undefined);
});
