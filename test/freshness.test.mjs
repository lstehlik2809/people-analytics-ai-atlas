import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {mapView, readRoute, routeHash} from '../routes.js';
import {currentEvaluations, freshnessLabels, freshnessSummary, matchesFreshness, matrixFreshness} from '../source-metadata.js';
import {profiles} from '../survey.js';
import {evidenceTable} from '../scripts/publication/downloads.mjs';
import {schema} from '../scripts/publication/evidence-schema.mjs';
import {escape, skillPage} from '../scripts/publication/pages.mjs';

const {areas} = JSON.parse(await readFile(new URL('../evidence.json', import.meta.url), 'utf8'));
const skills = areas.flatMap(a => a.skills);
const index = new Map(skills.map(skill => [skill.id, {skill}]));
const parse = hash => readRoute(hash, index, areas, profiles);
const matching = filter => skills.filter(s => matchesFreshness(s, filter)).map(s => s.id);

test('every cited claim explains freshness in the dataset, CSV and printable profile', () => {
  const definition = schema.$defs.source;
  assert.deepEqual(definition.properties.freshness.enum, freshnessLabels);
  for (const key of ['freshness', 'freshnessNote']) assert.ok(definition.required.includes(key));
  const csv = evidenceTable(areas);
  assert.match(csv, /"source_freshness","source_freshnessNote","source_updateUrl"/);
  for (const area of areas) for (const skill of area.skills) {
    const html = skillPage(area, skill, []);
    const link = html.match(/href="\.\.\/\.\.\/(#methods\/freshness[^"]*)"/);
    assert.ok(link, skill.id);
    assert.deepEqual(parse(link[1]).from, {page: 'map', skillId: skill.id});
    assert.equal(html.match(/class="source-freshness"/g)?.length, skill.evidence.length);
    for (const source of skill.evidence) {
      assert.ok(freshnessLabels.includes(source.freshness), source.title);
      assert.ok(source.freshnessNote.trim(), source.title);
      if (source.role === 'Assistance evidence') {
        assert.ok(source.model && source.evaluationDate, source.title);
      }
      if (source.updateUrl) {
        assert.equal(new URL(source.updateUrl).protocol, 'https:');
        assert.ok(html.includes(escape(source.updateUrl)), source.title);
      }
      assert.ok(html.includes(escape(source.freshnessNote)), source.title);
      const fields = [source.freshness, source.freshnessNote, source.updateUrl || ''];
      assert.ok(csv.includes(fields.map(s => '"' + s.replaceAll('"', '""') + '"').join(',')), source.title);
    }
  }
});

test('current usage or risk alone cannot qualify a skill for the current evaluation filter', () => {
  assert.deepEqual(matching(''), skills.map(s => s.id));
  assert.equal(matching('Current').length, 17); // Count reported in Methods for this edition.
  assert.deepEqual(matching(currentEvaluations).sort(), [
    'automate-workflows', 'code-comments', 'diagnose-changes', 'monitor-systems', 'predict-outcomes',
    'query-hr-data', 'validate-dashboards', 'validate-data', 'write-analysis-code'
  ]);
  const survey = index.get('design-surveys').skill;
  assert.equal(survey.grade, 'B');
  assert.ok(matchesFreshness(survey, 'Current'));
  assert.ok(!matchesFreshness(survey, currentEvaluations));
  assert.match(matrixFreshness(survey), /^0 of .* evaluations current$/);
  assert.match(freshnessSummary(survey).join('/'), /Usage · 1 current/);
  const feedback = index.get('interpret-feedback').skill;
  assert.equal(matrixFreshness(feedback), 'Current risk evidence');
  assert.ok(!matchesFreshness(feedback, currentEvaluations));
  const spider = index.get('query-hr-data').skill.evidence.find(s => s.title.startsWith('Spider 2.0'));
  assert.equal(spider.freshness, 'Historical');
  assert.equal(spider.updateUrl, 'https://spider2-sql.github.io/');
});

test('all freshness filters survive shared routes and Methods return paths', () => {
  for (const freshness of [...freshnessLabels, currentEvaluations]) {
    const route = parse(routeHash('map', '', {freshness}));
    assert.equal(mapView(route), 'matrix');
    assert.equal(route.freshness, freshness);
    for (const page of ['map', 'pilot', 'survey', 'results']) {
      const origin = {page, skillId: 'code-comments'};
      const context = {...origin, freshness, view: 'matrix', pilots: true, matrixSort: '-grade', stance: 'Pilot first'};
      const methods = parse(routeHash('methods', 'freshness', context));
      assert.equal(methods.section, 'freshness');
      assert.deepEqual(methods.from, origin);
      const restored = parse(routeHash(methods.from.page, methods.from.skillId, methods));
      for (const [k,v] of Object.entries(context)) assert.equal(restored[k], v);
    }
  }
  assert.equal(parse('#map?freshness=Unsupported').freshness, undefined);
  assert.equal(mapView(parse('#map?freshness=Unsupported')), 'workflow');
});

test('the checked-use comparison distinguishes covered tasks from distinct publications', () => {
  const checked = skills.filter(s => s.stance === 'Use with checks');
  const current = checked.filter(s => matchesFreshness(s, currentEvaluations));
  assert.equal(checked.length, 8);
  assert.deepEqual(current.map(s => s.id), ['query-hr-data', 'validate-data', 'write-analysis-code']);
  const studies = current.flatMap(s => s.evidence.filter(e => e.role === 'Assistance evidence' && e.freshness === 'Current'));
  assert.equal(new Set(studies.map(e => e.url)).size, 2);
  assert.ok(studies.every(e => e.publicationStatus === 'Preprint'));
});
