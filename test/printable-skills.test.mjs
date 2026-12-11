import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {evidenceCoverage} from '../source-metadata.js';
import {pilotTemplate} from '../scripts/publication/downloads.mjs';
import {skillPage} from '../scripts/publication/pages.mjs';

const {areas} = JSON.parse(await readFile(new URL('../evidence.json', import.meta.url), 'utf8'));

test('printable skill actions point to local tools before inviting survey responses', () => {
  for (const area of areas) {
    for (const skill of area.skills) {
      const html = skillPage(area, skill, []);
      const actions = html.match(/<nav[^>]+aria-label="Skill actions">(.+?)<\/nav>/s)[1];
      const target = skill.pilot ? 'pilot' : 'starter-tools';
      assert.ok(actions.startsWith(`<a href="#${target}">`), skill.id);
      assert.ok(html.includes(`id="${target}"`), skill.id);
      const survey = `href="../../#survey/${skill.id}"`;
      const evidence = html.indexOf('<section id="evidence">');
      assert.ok(actions.includes(survey), skill.id);
      assert.ok(actions.includes('href="#evidence"'), skill.id);
      const {scope, label} = evidenceCoverage(skill);
      assert.ok(actions.includes('Review ' + label) && html.includes(scope), skill.id);
      if (skill.pilot) {
        const worksheet = pilotTemplate(skill);
        for (const step of Object.values(skill.pilot)) assert.ok(worksheet.includes(step), skill.id);
        assert.ok(worksheet.includes('rejected work') && worksheet.includes('Units accepted'), skill.id);
      }
      assert.ok(html.indexOf(survey) < evidence && html.lastIndexOf(survey) > evidence, skill.id);
    }
  }
});

test('printable workflow links open a skill, offer both branches, or return to the directory', () => {
  const [area] = areas;
  const [skill, next] = area.skills;
  function continuation(step) {
    return skillPage(area, skill, [], undefined, step).match(/<nav[^>]+aria-label="Continue through the workflow">(.+?)<\/nav>/s)[1];
  }
  assert.ok(continuation({kind: 'skill', skill: next}).includes(`href="../${next.id}/"`));
  const alternatives = areas.filter(item => ['data', 'listening'].includes(item.id));
  const stage = continuation({kind: 'stage', title: 'Gather evidence', areas: alternatives});
  for (const alternative of alternatives) assert.ok(stage.includes(`href="../#${alternative.id}"`));
  assert.ok(continuation({kind: 'end'}).includes('href="../"'));
});
