import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {competencyRoute, groupCompetencies} from '../competencies.js';
import {mapView, readRoute, routeHash} from '../routes.js';
import {profiles} from '../survey.js';
import {competencyTable} from '../scripts/publication/downloads.mjs';
import {escape, skillPage} from '../scripts/publication/pages.mjs';
import {caseSkills, pollSkills} from '../backend/worker/skills.js';

const read = async file => JSON.parse(await readFile(new URL('../' + file, import.meta.url), 'utf8'));
const {areas, competencies} = await read('evidence.json');
const skills = new Map(areas.flatMap(area => area.skills.map(skill => [skill.id, {area, skill}])));
const groups = groupCompetencies(competencies, areas);
const parse = hash => readRoute(hash, skills, areas, profiles, groups);

test('one primary AIHR link per task, related skills never duplicate a task within a dimension', () => {
  assert.equal(competencies.filter(c => c.domain === 'HR Technology & Analytics').length, 10);
  const primaryIds = [];
  for (const {id, tasks} of groups.values()) {
    assert.equal(new Set(tasks.map(t => t.skill.id)).size, tasks.length);
    assert.equal(tasks.length === 0, id === 'platforms');
    for (const {skill, primary} of tasks) if (primary) primaryIds.push(skill.id);
  }
  assert.deepEqual(primaryIds.sort(), [...skills.keys()].sort());
  const invalid = competencyLinks => [{skills: [{id: 'bad', competencyLinks}]}];
  const link = {id: 'analytics', reason: 'Reason'};
  for (const links of [[], [link, link], [{...link, id: 'unknown'}], [{...link, reason: ' '}]]) {
    assert.throws(() => groupCompetencies(competencies, invalid(links)));
  }
});

test('dimension selection and table filters survive skill, pilot, results and Methods links', () => {
  for (const {id, tasks} of groups.values()) {
    const selection = parse(competencyRoute({matrixSort: '-grade', pilots: true, stage: 'analysis'}, id));
    assert.equal(mapView(selection), 'competencies');
    assert.equal(selection.dimension, id);
    for (const {skill} of tasks) {
      const detail = parse(routeHash('map', skill.id, selection));
      const pilot = skill.pilot ? parse(routeHash('pilot', skill.id, detail)) : detail;
      const results = parse(routeHash('results', skill.id, pilot));
      const methods = parse(routeHash('methods', 'competencies', results));
      assert.equal(methods.section, 'competencies');
      assert.deepEqual(methods.from, {page: 'results', skillId: skill.id});
      assert.deepEqual(parse(routeHash('map', '', methods)), selection);
    }
  }
  assert.equal(mapView(parse('#map?dimension=insights')), 'competencies');
  assert.equal(mapView(parse('#map?dimension=invalid')), 'workflow');
  assert.equal(parse('#map?view=competencies&dimension=invalid').dimension, undefined);
});

test('print profiles and CSV explain the same dimension links as the interactive map', () => {
  const csv = competencyTable(groups);
  const primary = csv.split('\r\n').filter(row => row.includes('"Primary"'));
  assert.equal(primary.length, skills.size);
  assert.match(csv, /"platforms".*"Outside scope"/);
  for (const {area, skill} of skills.values()) {
    const page = skillPage(area, skill, [], undefined, undefined, groups);
    for (const {id, reason} of skill.competencyLinks) {
      assert.ok(page.includes(escape(competencyRoute({}, id))));
      assert.ok(page.includes(escape(reason)));
      assert.ok(csv.includes('"' + reason.replaceAll('"', '""') + '"'));
    }
  }
});

test('the v4 questionnaire and fallback snapshot cover the same tasks as the map', async () => {
  const snapshot = await read('results-snapshot.json');
  assert.equal(skills.size, 27);
  assert.equal(caseSkills.length, 22);
  assert.equal(snapshot.data.version, 4);
  assert.deepEqual([...pollSkills].sort(), [...skills.keys()].sort());
  assert.deepEqual(Object.keys(snapshot.data.skills).sort(), [...pollSkills].sort());
});
